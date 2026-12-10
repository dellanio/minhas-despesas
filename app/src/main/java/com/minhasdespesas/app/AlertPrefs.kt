package com.minhasdespesas.app

import android.content.Context

/** Liga/desliga os avisos nativos (orcamento e contas a vencer) e guarda o que ja foi avisado. */
object AlertPrefs {
    private const val PREFS = "alert_prefs"
    const val BUDGET = "budget"
    const val REMINDERS = "reminders"
    private const val SENT = "sent"

    fun enabled(ctx: Context, name: String): Boolean =
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean("on_$name", true)

    fun set(ctx: Context, name: String, on: Boolean) {
        if (name != BUDGET && name != REMINDERS) return
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean("on_$name", on).apply()
    }

    /**
     * Marca um aviso como enviado. Retorna false se ele ja tinha sido enviado antes.
     * [keep] decide quais marcas antigas continuam guardadas (as demais sao descartadas, para a lista nao crescer sem fim).
     */
    @Synchronized
    fun markSent(ctx: Context, key: String, keep: (String) -> Boolean): Boolean {
        val sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val cur = (sp.getStringSet(SENT, emptySet()) ?: emptySet()).filter(keep).toMutableSet()
        if (key in cur) return false
        cur.add(key)
        sp.edit().putStringSet(SENT, cur).apply()
        return true
    }
}
