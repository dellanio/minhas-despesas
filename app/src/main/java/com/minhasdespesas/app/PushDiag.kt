package com.minhasdespesas.app

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/**
 * Últimas notificações com cara de valor (ex.: 25,90) que NÃO viraram despesa, com o motivo.
 * Fica cifrado no aparelho, guarda só 25 itens e só entra texto que contém um valor monetário.
 */
object PushDiag {
    private const val PREFS = "push_diag"
    private const val KEY = "items"
    private val NUM = Regex("\\d+[.,]\\d{2}")

    @Synchronized
    fun record(ctx: Context, pkg: String, text: String, reason: String, force: Boolean) {
        if (force || !NUM.containsMatchIn(text)) return
        val sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val arr = try { JSONArray(sp.getSecret(KEY, "[]")) } catch (_: Exception) { JSONArray() }
        val out = JSONArray()
        out.put(JSONObject().put("pkg", pkg).put("text", text.take(300)).put("reason", reason).put("ts", System.currentTimeMillis()))
        for (i in 0 until minOf(arr.length(), 24)) out.put(arr.get(i))
        sp.edit().putSecret(KEY, out.toString()).apply()
    }

    @Synchronized
    fun json(ctx: Context): String = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getSecret(KEY, "[]") ?: "[]"

    @Synchronized
    fun clear(ctx: Context) { ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().remove(KEY).apply() }
}
