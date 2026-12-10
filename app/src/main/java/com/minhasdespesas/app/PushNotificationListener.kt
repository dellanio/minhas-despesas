package com.minhasdespesas.app

import android.app.Notification
import android.os.Handler
import android.os.Looper
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import java.util.concurrent.ConcurrentHashMap

/** Captura notificacoes push financeiras de qualquer app instalado, coalescendo disparos simultaneos. */
class PushNotificationListener : NotificationListenerService() {

    private data class PendingPush(
        val pkg: String,
        val sbnKey: String,
        val appName: String,
        val combined: String,
        val cents: Long,
        val ts: Long,
        val runnable: Runnable
    )

    companion object {
        private const val COALESCE_MS = 850L
        private const val KEY_DEDUP_MS = 45 * 60 * 1000L
        private val seenSbnKeyAmount = ConcurrentHashMap<String, Long>()
        private val pendingByBurstKey = ConcurrentHashMap<String, PendingPush>()
        private val mainHandler = Handler(Looper.getMainLooper())
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        if (sbn == null) return

        val pkg = sbn.packageName ?: return
        if (pkg == packageName) return

        val notif = sbn.notification ?: return
        // Ignora resumos de grupo e notificacoes continuas (player, GPS, saldo fixo)
        if ((notif.flags and Notification.FLAG_GROUP_SUMMARY) != 0) return
        if ((notif.flags and Notification.FLAG_ONGOING_EVENT) != 0) return

        val extras = notif.extras ?: return
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim() ?: ""
        val text = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim() ?: ""
        val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.trim() ?: ""
        val subText = extras.getCharSequence(Notification.EXTRA_SUB_TEXT)?.toString()?.trim() ?: ""
        val lines = extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES)
            ?.mapNotNull { it?.toString()?.trim()?.takeIf { s -> s.isNotEmpty() } }
            ?: emptyList()

        // Apps de mensagem/banco com MessagingStyle guardam o texto em EXTRA_MESSAGES, deixando EXTRA_TEXT vazio
        val messages = try {
            extras.getParcelableArray(Notification.EXTRA_MESSAGES)
                ?.mapNotNull { (it as? android.os.Bundle)?.getCharSequence("text")?.toString()?.trim()?.takeIf { s -> s.isNotEmpty() } }
                ?: emptyList()
        } catch (_: Exception) { emptyList() }

        // Prefere bigText ou text direto; so usa InboxStyle (lines) quando text e bigText estao vazios,
        // evitando capturar resumos de multiplas notificacoes antigas sem FLAG_GROUP_SUMMARY
        val bodyPart = when {
            bigText.isNotBlank() && (text.isBlank() || bigText.contains(text, ignoreCase = true)) -> bigText
            text.isNotBlank() && bigText.isBlank() -> text
            text.isNotBlank() && bigText.isNotBlank() -> "$text - $bigText"
            lines.size == 1 -> lines[0]
            lines.isEmpty() && messages.isNotEmpty() -> messages.last()
            else -> ""
        }

        val parts = mutableListOf<String>()
        if (title.isNotBlank() && !bodyPart.startsWith(title, ignoreCase = true)) parts.add(title)
        if (bodyPart.isNotBlank()) parts.add(bodyPart)
        if (subText.isNotBlank() && !bodyPart.contains(subText, ignoreCase = true) && !title.equals(subText, ignoreCase = true)) {
            parts.add(subText)
        }

        val combined = SmsStore.normalize(parts.joinToString(" - "))
        if (combined.isBlank()) return
        if (!SmsStore.looksFinancial(combined)) return
        if (!SmsStore.isExpenseLike(combined)) return

        val cents = SmsStore.extractAmountCents(combined)
        if (cents <= 0L) return

        val appName = try {
            val pm = packageManager
            val appInfo = pm.getApplicationInfo(pkg, 0)
            pm.getApplicationLabel(appInfo).toString()
        } catch (_: Exception) {
            pkg
        }

        PushAppFilter.recordSeenApp(this, pkg, appName)
        if (PushAppFilter.isBlocked(this, pkg)) return

        val now = System.currentTimeMillis()
        val sbnKey = sbn.key ?: ""

        synchronized(pendingByBurstKey) {
            seenSbnKeyAmount.entries.removeIf { now - it.value > KEY_DEDUP_MS }
            val keyAmountSig = if (sbnKey.isNotBlank()) "$sbnKey|$cents" else ""
            if (keyAmountSig.isNotEmpty() && seenSbnKeyAmount.containsKey(keyAmountSig)) {
                return
            }

            // Agrupa disparos simultaneos do mesmo app + mesmo valor numa janela de 850ms,
            // mantendo o texto mais detalhado (ex: quando o Android posta a notificacao compacta e logo em seguida expande bigText)
            val burstKey = "$pkg|$cents"
            val existing = pendingByBurstKey[burstKey]
            if (existing != null) {
                mainHandler.removeCallbacks(existing.runnable)
            }
            val bestText = if (existing != null && scoreDetail(existing.combined) > scoreDetail(combined)) {
                existing.combined
            } else {
                combined
            }
            val bestKey = sbnKey.ifBlank { existing?.sbnKey ?: "" }

            val appCtx = applicationContext
            val runnable = Runnable {
                val chosen: PendingPush? = synchronized(pendingByBurstKey) {
                    val p = pendingByBurstKey.remove(burstKey)
                    if (p != null && p.sbnKey.isNotBlank()) {
                        seenSbnKeyAmount["${p.sbnKey}|${p.cents}"] = System.currentTimeMillis()
                    }
                    p
                }
                if (chosen != null) {
                    val itemId = SmsStore.add(appCtx, chosen.appName, chosen.combined, chosen.ts, "push", chosen.pkg)
                    if (itemId != null) {
                        // Cada etapa isolada: uma falha (ex.: nuvem, alerta) não pode derrubar o app nem perder o lançamento já enfileirado
                        runCatching { Notifier.show(appCtx, chosen.combined, chosen.appName, "push", itemId, chosen.ts) }
                        runCatching { FirestoreBgSync.enqueueExpense(appCtx, itemId, chosen.appName, chosen.pkg, chosen.combined, chosen.ts, "push") }
                        runCatching { MainActivity.current?.get()?.notifyJs() }
                    }
                }
            }
            pendingByBurstKey[burstKey] = PendingPush(pkg, bestKey, appName, bestText, cents, existing?.ts ?: now, runnable)
            mainHandler.postDelayed(runnable, COALESCE_MS)
        }
    }

    private fun scoreDetail(s: String): Int {
        var score = s.length
        if (Regex("\\b(?:em|no|na|local:|para)\\s+[A-Za-zÀ-ÿ0-9]", RegexOption.IGNORE_CASE).containsMatchIn(s)) score += 50
        return score
    }
}
