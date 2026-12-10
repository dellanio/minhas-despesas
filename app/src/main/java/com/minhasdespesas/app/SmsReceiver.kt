package com.minhasdespesas.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony

/** Recebe SMS mesmo com o app fechado e guarda os de compras na fila. */
class SmsReceiver : BroadcastReceiver() {

    override fun onReceive(ctx: Context, intent: Intent) {
        if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
        val msgs = Telephony.Sms.Intents.getMessagesFromIntent(intent) ?: return

        // SMS longos chegam em partes: junta por remetente
        val byFrom = LinkedHashMap<String, StringBuilder>()
        for (m in msgs) {
            if (m == null) continue
            byFrom.getOrPut(m.displayOriginatingAddress ?: "") { StringBuilder() }.append(m.displayMessageBody ?: "")
        }

        val now = System.currentTimeMillis()
        var queued = false
        for ((from, sb) in byFrom) {
            val body = SmsStore.normalize(sb.toString())
            if (!SmsStore.looksFinancial(body)) continue
            val itemId = SmsStore.add(ctx, from, body, now, "sms") ?: continue
            queued = true
            if (SmsStore.isExpenseLike(body)) {
                runCatching { Notifier.show(ctx, body, from, "sms", itemId, now) }
                runCatching { FirestoreBgSync.enqueueExpense(ctx, itemId, from, "", body, now, "sms") }
            }
        }
        if (queued) MainActivity.current?.get()?.notifyJs()
    }
}
