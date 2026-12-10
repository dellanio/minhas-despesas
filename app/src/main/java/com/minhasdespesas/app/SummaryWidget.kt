package com.minhasdespesas.app

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import java.time.YearMonth
import java.time.format.TextStyle
import java.util.Locale

/** Widget de resumo: gasto do mes, quanto do orcamento ja foi usado e um atalho para lancar uma despesa. */
class SummaryWidget : AppWidgetProvider() {
    override fun onUpdate(ctx: Context, mgr: AppWidgetManager, ids: IntArray) {
        val views = build(ctx)
        ids.forEach { mgr.updateAppWidget(it, views) }
    }

    companion object {
        /** Redesenha todos os widgets colocados na tela. Chamado a cada gravacao do resumo. */
        fun refresh(ctx: Context) {
            try {
                val mgr = AppWidgetManager.getInstance(ctx)
                val ids = mgr.getAppWidgetIds(ComponentName(ctx, SummaryWidget::class.java))
                if (ids.isEmpty()) return
                val views = build(ctx)
                ids.forEach { mgr.updateAppWidget(it, views) }
            } catch (_: Exception) { }
        }

        /** Textos do widget: separado da UI para poder testar sem Android. */
        fun texts(d: Snapshot.Data?, now: YearMonth): Triple<String, String, String> {
            val month = now.month.getDisplayName(TextStyle.FULL, Locale("pt", "BR"))
            if (d == null) return Triple("Minhas Despesas", "—", "Abra o app para começar")
            if (d.ym != now.toString()) return Triple("Despesas em $month", "—", "Abra o app para atualizar o mês")
            val sub = when {
                d.budget > 0 -> {
                    val pct = Math.round(d.total / d.budget * 100.0)
                    val left = d.budget - d.total
                    "$pct% do orçamento · " + if (left >= 0) "restam ${BudgetMath.brl(left)}" else "estourou ${BudgetMath.brl(-left)}"
                }
                d.income > 0 -> "Receitas ${BudgetMath.brl(d.income)} · saldo ${BudgetMath.brl(d.income - d.total)}"
                else -> "Toque para abrir"
            }
            return Triple("Despesas em $month", BudgetMath.brl(d.total), sub)
        }

        private fun build(ctx: Context): RemoteViews {
            val (title, amount, sub) = texts(Snapshot.load(ctx), YearMonth.now())
            val v = RemoteViews(ctx.packageName, R.layout.widget_summary)
            v.setTextViewText(R.id.widget_title, title)
            v.setTextViewText(R.id.widget_amount, amount)
            v.setTextViewText(R.id.widget_sub, sub)
            val flags = PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
            val open = Intent(ctx, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            v.setOnClickPendingIntent(R.id.widget_root, PendingIntent.getActivity(ctx, 1, open, flags))
            val add = Intent(ctx, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP).putExtra("action", "add")
            v.setOnClickPendingIntent(R.id.widget_add, PendingIntent.getActivity(ctx, 2, add, flags))
            return v
        }
    }
}
