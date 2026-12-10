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
        @Volatile var instance: PushNotificationListener? = null
    }

    override fun onListenerConnected() { instance = this }
    override fun onListenerDisconnected() { if (instance === this) instance = null }
    override fun onDestroy() { if (instance === this) instance = null; super.onDestroy() }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        if (sbn == null) return
        try { handle(sbn, false) } catch (_: Exception) {}
    }

    /** Lê as notificações que já estão na tela e as trata como se tivessem acabado de chegar (sem o filtro de palavras). */
    fun scanActive(): String {
        val list = try { activeNotifications } catch (_: Exception) { null } ?: return "Não foi possível ler as notificações ativas."
        var added = 0; var seen = 0
        for (sbn in list) {
            try {
                val r = handle(sbn, true)
                if (r == "ok") added++ else if (r != null) seen++
            } catch (_: Exception) {}
        }
        if (added > 0) MainActivity.current?.get()?.notifyJs()
        return if (added > 0) "$added compra(s) adicionada(s) para revisão." else if (seen > 0) "Nenhuma compra nova: as notificações financeiras já tinham sido lidas ou foram ignoradas." else "Nenhuma notificação com valor em R$ está na tela agora."
    }

    /** Devolve "ok" (enfileirada), um motivo (ignorada) ou null (notificação sem interesse). */
    private fun handle(sbn: StatusBarNotification, force: Boolean): String? {
        val pkg = sbn.packageName ?: return null
        if (pkg == packageName) return null

        val notif = sbn.notification ?: return null
        // Ignora resumos de grupo e notificacoes continuas (player, GPS, saldo fixo)
        if ((notif.flags and Notification.FLAG_GROUP_SUMMARY) != 0) return null
        if ((notif.flags and Notification.FLAG_ONGOING_EVENT) != 0) return null

        val extras = notif.extras ?: return null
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
        if (combined.isBlank()) return null
        if (!SmsStore.looksFinancial(combined)) {
            PushDiag.record(this, pkg, combined, "sem valor em R$", force)
            return null
        }
        if (!force && !SmsStore.isExpenseLike(combined)) {
            PushDiag.record(this, pkg, combined, SmsStore.rejectReason(combined) ?: "não reconhecida", false)
            return "ignorada"
        }

        val cents = SmsStore.extractAmountCents(combined)
        if (cents <= 0L) { PushDiag.record(this, pkg, combined, "valor não reconhecido", force); return "ignorada" }

        val appName = try {
            val pm = packageManager
            val appInfo = pm.getApplicationInfo(pkg, 0)
            pm.getApplicationLabel(appInfo).toString()
        } catch (_: Exception) {
            pkg
        }

        PushAppFilter.recordSeenApp(this, pkg, appName)
        if (PushAppFilter.isBlocked(this, pkg)) { PushDiag.record(this, pkg, combined, "app na lista de ignorados", force); return "ignorada" }

        if (force) {
            val id = SmsStore.add(applicationContext, appName, combined, sbn.postTime, "push", pkg)
            if (id == null) return "ignorada"
            runCatching { Notifier.show(applicationContext, combined, appName, "push", id, sbn.postTime) }
            runCatching { FirestoreBgSync.enqueueExpense(applicationContext, id, appName, pkg, combined, sbn.postTime, "push") }
            return "ok"
        }

        val now = System.currentTimeMillis()
        val sbnKey = sbn.key ?: ""

        synchronized(pendingByBurstKey) {
            seenSbnKeyAmount.entries.removeIf { now - it.value > KEY_DEDUP_MS }
            val keyAmountSig = if (sbnKey.isNotBlank()) "$sbnKey|$cents" else ""
            if (keyAmountSig.isNotEmpty() && seenSbnKeyAmount.containsKey(keyAmountSig)) {
                return "ignorada"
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
        return "ok"
    }

    private fun scoreDetail(s: String): Int {
        var score = s.length
        if (Regex("\\b(?:em|no|na|local:|para)\\s+[A-Za-zÀ-ÿ0-9]", RegexOption.IGNORE_CASE).containsMatchIn(s)) score += 50
        return score
    }
}
