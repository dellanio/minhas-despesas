package com.minhasdespesas.app

import android.content.Context
import java.time.LocalDate

/** Avisa de contas fixas e parcelas que vencem hoje ou amanha e ainda nao foram marcadas como pagas. */
object BillReminders {
    data class Due(val bill: Snapshot.Bill, val inDays: Int)

    /** Regra pura (testavel): contas nao pagas com vencimento hoje (0) ou amanha (1). */
    fun due(bills: List<Snapshot.Bill>, today: LocalDate): List<Due> = bills.mapNotNull { b ->
        if (b.paid || b.value <= 0.0) return@mapNotNull null
        val d = try { LocalDate.parse(b.date) } catch (_: Exception) { return@mapNotNull null }
        val days = java.time.temporal.ChronoUnit.DAYS.between(today, d).toInt()
        if (days == 0 || days == 1) Due(b, days) else null
    }

    fun run(ctx: Context, today: LocalDate = LocalDate.now()) {
        if (!AlertPrefs.enabled(ctx, AlertPrefs.REMINDERS)) return
        val snap = Snapshot.load(ctx) ?: return
        val floor = today.minusDays(40).toString()
        for (d in due(snap.bills, today)) {
            val key = "R|${d.bill.date}|${d.bill.id}|${d.inDays}"
            if (!AlertPrefs.markSent(ctx, key) { !it.startsWith("R|") || it.substring(2, 12) >= floor }) continue
            val title = if (d.inDays == 0) "Conta vence hoje" else "Conta vence amanhã"
            Notifier.alert(ctx, 800_000 + (key.hashCode() and 0x3ffff), title, "${d.bill.desc} — ${BudgetMath.brl(d.bill.value)}")
        }
    }
}
