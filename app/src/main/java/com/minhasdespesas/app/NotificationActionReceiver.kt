package com.minhasdespesas.app

import android.app.NotificationManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Processa o botao 'Excluir' clicado diretamente na notificacao do Android. */
class NotificationActionReceiver : BroadcastReceiver() {
    companion object {
        const val ACTION_DELETE = "com.minhasdespesas.app.ACTION_DELETE_EXPENSE"
    }

    override fun onReceive(ctx: Context, intent: Intent?) {
        if (intent?.action != ACTION_DELETE) return
        val itemId = intent.getStringExtra("item_id") ?: ""
        val notifId = intent.getIntExtra("notif_id", -1)
        val body = intent.getStringExtra("body") ?: ""
        val ts = intent.getLongExtra("ts", System.currentTimeMillis())

        if (notifId >= 0) {
            ctx.getSystemService(NotificationManager::class.java)?.cancel(notifId)
        }
        if (itemId.isNotEmpty() || body.isNotEmpty()) {
            SmsStore.markDismissed(ctx, itemId, body, ts)
        }
        if (itemId.isNotEmpty()) {
            FirestoreBgSync.enqueueDelete(ctx, itemId)
        }
        MainActivity.current?.get()?.notifyJs()
    }
}
