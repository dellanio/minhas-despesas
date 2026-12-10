package com.minhasdespesas.app

import android.content.Context

/** Avisa quando uma compra capturada em segundo plano leva uma categoria a 80% ou 100% do orçamento. */
object BudgetAlerts {
    fun onExpense(ctx: Context, catId: String, date: String, value: Double) {
        if (value <= 0.0 || catId.isBlank() || !AlertPrefs.enabled(ctx, AlertPrefs.BUDGET)) return
        val (next, before) = Snapshot.addExpense(ctx, catId, date, value) ?: return
        val cat = next.cats.firstOrNull { it.id == catId } ?: return
        val level = BudgetMath.crossedLevel(before.spent, cat.spent, cat.budget)
        if (level == 0) return
        if (!AlertPrefs.markSent(ctx, "B|${next.ym}|$catId|$level") { it.startsWith("B|${next.ym}|") || !it.startsWith("B|") }) return
        val pct = Math.round(cat.spent / cat.budget * 100.0)
        val title = if (level >= 100) "${cat.name}: orçamento estourado" else "${cat.name}: $pct% do orçamento"
        val text = "${BudgetMath.brl(cat.spent)} de ${BudgetMath.brl(cat.budget)} em ${next.ym.takeLast(2)}/${next.ym.take(4)}"
        Notifier.alert(ctx, 700_000 + (catId.hashCode() and 0xffff) * 2 + (if (level >= 100) 1 else 0), title, text)
    }
}
