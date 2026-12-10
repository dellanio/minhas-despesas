package com.minhasdespesas.app

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.os.Build

object Notifier {
    private const val CHANNEL = "compras"

    fun createChannel(ctx: Context) {
        val nm = ctx.getSystemService(NotificationManager::class.java) ?: return
        val ch = NotificationChannel(CHANNEL, "Compras detectadas", NotificationManager.IMPORTANCE_HIGH)
        ch.description = "Mostra a categoria sugerida e permite editar ou excluir rapidamente"
        nm.createNotificationChannel(ch)
    }

    fun show(
        ctx: Context,
        body: String,
        from: String = "",
        source: String = "sms",
        itemId: String = "",
        ts: Long = System.currentTimeMillis()
    ) {
        if (Build.VERSION.SDK_INT >= 33 &&
            ctx.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) return
        createChannel(ctx)

        val suggestion = ExpenseClassifier.classify(ctx, from, body, source, ts)
        val notifId = if (itemId.isNotEmpty()) {
            ((itemId.hashCode() and 0x7fffffff) % 800_000) + 10_000
        } else {
            (System.currentTimeMillis() % 800_000).toInt() + 10_000
        }

        // Intent para abrir o app direto na tela de Editar este lancamento
        val editIntent = Intent(ctx, MainActivity::class.java).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            putExtra("action", "edit")
            putExtra("edit_id", itemId)
            putExtra("notif_id", notifId)
        }
        val editPi = PendingIntent.getActivity(
            ctx,
            notifId * 3,
            editIntent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        // Intent em background para Excluir sem precisar abrir o app
        val delIntent = Intent(ctx, NotificationActionReceiver::class.java).apply {
            action = NotificationActionReceiver.ACTION_DELETE
            putExtra("item_id", itemId)
            putExtra("notif_id", notifId)
            putExtra("body", body)
            putExtra("ts", ts)
        }
        val delPi = PendingIntent.getBroadcast(
            ctx,
            notifId * 3 + 1,
            delIntent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        val title = "${suggestion.valueFormatted} · ${suggestion.desc}"
        val summary = "${suggestion.categoryLabel} · ${suggestion.originLabel}"
        val expandedText = buildString {
            append("Nota sugerida: ${suggestion.categoryLabel}\n")
            append("Estabelecimento: ${suggestion.desc} (${suggestion.valueFormatted})\n")
            append("Origem: ${suggestion.originLabel}\n\n")
            append(body)
        }

        val editAction = Notification.Action.Builder(
            null,
            "✏️ Editar",
            editPi
        ).build()

        val deleteAction = Notification.Action.Builder(
            null,
            "🗑️ Excluir",
            delPi
        ).build()

        val n = Notification.Builder(ctx, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat)
            .setContentTitle(title)
            .setContentText(summary)
            .setSubText(suggestion.categoryLabel)
            .setStyle(
                Notification.BigTextStyle()
                    .setBigContentTitle(title)
                    .setSummaryText(suggestion.categoryLabel)
                    .bigText(expandedText)
            )
            .setColor(Color.parseColor("#D4F56A"))
            .setAutoCancel(true)
            .setContentIntent(editPi)
            .addAction(editAction)
            .addAction(deleteAction)
            .build()

        ctx.getSystemService(NotificationManager::class.java)?.notify(notifId, n)
    }

    private const val CHANNEL_ALERTS = "alertas"

    /** Aviso simples (orcamento, conta a vencer). Toque abre o app. */
    fun alert(ctx: Context, notifId: Int, title: String, text: String) {
        if (Build.VERSION.SDK_INT >= 33 &&
            ctx.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) return
        val nm = ctx.getSystemService(NotificationManager::class.java) ?: return
        nm.createNotificationChannel(NotificationChannel(CHANNEL_ALERTS, "Alertas e lembretes", NotificationManager.IMPORTANCE_DEFAULT).apply {
            description = "Orçamento perto do limite e contas a vencer"
        })
        val open = PendingIntent.getActivity(
            ctx, notifId, Intent(ctx, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        val n = Notification.Builder(ctx, CHANNEL_ALERTS)
            .setSmallIcon(R.drawable.ic_stat)
            .setContentTitle(title)
            .setContentText(text)
            .setStyle(Notification.BigTextStyle().bigText(text))
            .setColor(Color.parseColor("#D4F56A"))
            .setAutoCancel(true)
            .setContentIntent(open)
            .build()
        nm.notify(notifId, n)
    }
}
