package com.minhasdespesas.app

import android.content.Context
import org.json.JSONObject
import java.util.Locale

/** Matematica de orcamento, sem dependencia de Android (testavel em JVM). */
object BudgetMath {
    /** 100 ou 80 quando o gasto cruza o limite do orcamento; 0 caso contrario. */
    fun crossedLevel(prevSpent: Double, nextSpent: Double, budget: Double): Int {
        if (budget <= 0.0) return 0
        val a = prevSpent / budget * 100.0
        val b = nextSpent / budget * 100.0
        return when {
            a < 100.0 && b >= 100.0 -> 100
            a < 80.0 && b >= 80.0 -> 80
            else -> 0
        }
    }

    fun brl(v: Double): String = "R$ " + String.format(Locale("pt", "BR"), "%,.2f", v)
}

/**
 * Resumo do mes enviado pelo app (JS) a cada gravacao: totais, orcamentos por categoria e contas a pagar.
 * Serve ao widget, aos alertas de orcamento e aos lembretes de contas, que rodam sem abrir a WebView.
 * Fica cifrado no Keystore, como as demais filas.
 */
object Snapshot {
    private const val PREFS = "snapshot"
    private const val KEY = "data"

    data class Cat(val id: String, val name: String, val budget: Double, val spent: Double)
    data class Bill(val id: String, val desc: String, val value: Double, val date: String, val paid: Boolean)
    data class Data(
        val ym: String, val total: Double, val income: Double, val budget: Double,
        val cats: List<Cat>, val bills: List<Bill>
    )

    fun parse(json: String): Data? = try {
        val o = JSONObject(json)
        val ym = o.getString("ym")
        if (!Regex("^\\d{4}-\\d{2}$").matches(ym)) null else {
            val cats = o.optJSONArray("cats")?.let { a ->
                (0 until a.length()).mapNotNull { i ->
                    a.optJSONObject(i)?.let { c -> Cat(c.optString("id"), c.optString("name"), c.optDouble("budget", 0.0), c.optDouble("spent", 0.0)) }
                }
            } ?: emptyList()
            val bills = o.optJSONArray("bills")?.let { a ->
                (0 until a.length()).mapNotNull { i ->
                    a.optJSONObject(i)?.let { b -> Bill(b.optString("id"), b.optString("desc"), b.optDouble("value", 0.0), b.optString("date"), b.optBoolean("paid", false)) }
                }
            } ?: emptyList()
            Data(ym, o.optDouble("total", 0.0), o.optDouble("income", 0.0), o.optDouble("budget", 0.0), cats, bills)
        }
    } catch (_: Exception) { null }

    fun toJson(d: Data): String = JSONObject().apply {
        put("ym", d.ym); put("total", d.total); put("income", d.income); put("budget", d.budget)
        put("cats", org.json.JSONArray().also { a -> d.cats.forEach { a.put(JSONObject().put("id", it.id).put("name", it.name).put("budget", it.budget).put("spent", it.spent)) } })
        put("bills", org.json.JSONArray().also { a -> d.bills.forEach { a.put(JSONObject().put("id", it.id).put("desc", it.desc).put("value", it.value).put("date", it.date).put("paid", it.paid)) } })
    }.toString()

    @Synchronized
    fun save(ctx: Context, json: String): Boolean {
        if (json.length > 200_000) return false
        val d = parse(json) ?: return false
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putSecret(KEY, toJson(d)).commit()
        SummaryWidget.refresh(ctx.applicationContext)
        return true
    }

    @Synchronized
    fun load(ctx: Context): Data? {
        val s = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getSecret(KEY, null) ?: return null
        return parse(s)
    }

    /** Soma uma despesa capturada em segundo plano ao resumo, para o alerta ja enxergar o gasto novo. */
    @Synchronized
    fun addExpense(ctx: Context, catId: String, date: String, value: Double): Pair<Data, Cat>? {
        val d = load(ctx) ?: return null
        if (date.take(7) != d.ym) return null
        val before = d.cats.firstOrNull { it.id == catId }
        val cats = d.cats.map { if (it.id == catId) it.copy(spent = it.spent + value) else it }
        val next = d.copy(total = d.total + value, cats = cats)
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putSecret(KEY, toJson(next)).commit()
        SummaryWidget.refresh(ctx.applicationContext)
        return before?.let { next to it }
    }
}
