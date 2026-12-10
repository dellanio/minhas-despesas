package com.minhasdespesas.app

import android.app.job.JobInfo
import android.app.job.JobScheduler
import android.content.ComponentName
import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.Locale
import java.util.concurrent.Executors

/** Sincroniza despesas e exclusoes diretamente no Firestore em background via REST API (sem precisar abrir a WebView). */
object FirestoreBgSync {
    private const val PREFS = "firestore_bg_sync"
    private const val KEY_API_KEY = "api_key"
    private const val KEY_PROJECT_ID = "project_id"
    private const val KEY_UID = "uid"
    private const val KEY_REFRESH = "refresh_token"
    private const val KEY_ID_TOKEN = "id_token"
    private const val KEY_EXPIRES_AT = "expires_at"
    private const val KEY_OPS = "ops"
    private const val JOB_ID = 9401

    private val executor = Executors.newSingleThreadExecutor()

    @Synchronized
    fun saveAuth(ctx: Context, apiKey: String, projectId: String, uid: String, refreshToken: String) {
        if (apiKey.isBlank() || projectId.isBlank() || uid.isBlank() || refreshToken.isBlank()) return
        val sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val prevUid = sp.getString(KEY_UID, "")
        val edit = sp.edit()
            .putString(KEY_API_KEY, apiKey.trim())
            .putString(KEY_PROJECT_ID, projectId.trim())
            .putString(KEY_UID, uid.trim())
            .putString(KEY_REFRESH, SecretBox.seal(refreshToken.trim()))
        if (prevUid != uid.trim()) {
            edit.remove(KEY_ID_TOKEN).putLong(KEY_EXPIRES_AT, 0L)
        }
        edit.commit()
        triggerAsyncFlush(ctx.applicationContext)
    }

    @Synchronized
    fun clearAuth(ctx: Context) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .remove(KEY_UID)
            .remove(KEY_REFRESH)
            .remove(KEY_ID_TOKEN)
            .putLong(KEY_EXPIRES_AT, 0L)
            .commit()
    }

    /**
     * Le um token cifrado. Um valor ainda em texto puro (gravado por versoes antigas) e cifrado na hora;
     * um valor que nao abre (chave do Keystore perdida) e apagado e o app pede o login de novo pela WebView.
     */
    @Synchronized
    private fun readSecret(ctx: Context, key: String): String? {
        val sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val stored = sp.getString(key, null)
        if (stored.isNullOrBlank()) return null
        if (!SecretBox.isSealed(stored)) {
            return try { sp.edit().putString(key, SecretBox.seal(stored)).commit(); stored } catch (_: Exception) { stored }
        }
        return SecretBox.open(stored) ?: run { sp.edit().remove(key).commit(); null }
    }

    /** Migra os tokens antigos em texto puro para o formato cifrado (chamado ao abrir o app). */
    fun migrateSecrets(ctx: Context) {
        try { readSecret(ctx, KEY_REFRESH); readSecret(ctx, KEY_ID_TOKEN) } catch (_: Exception) {}
    }

    fun enqueueExpense(
        ctx: Context,
        itemId: String,
        from: String,
        pkg: String,
        body: String,
        ts: Long,
        source: String
    ) {
        val appCtx = ctx.applicationContext
        val s = ExpenseClassifier.classify(appCtx, from, body, source, ts)
        if (s.value <= 0.0) return

        val hash = ExpenseClassifier.smsHash(body)
        val raw = body.take(400)

        val opObj = if (s.installmentTotal >= 2) {
            val startYm = shiftMonth(s.date.take(7), -(s.installmentCurrent - 1).coerceAtLeast(0))
            val day = s.date.takeLast(2).toIntOrNull() ?: 1
            val data = JSONObject()
                .put("id", itemId)
                .put("nativeId", itemId)
                .put("type", "despesa")
                .put("desc", s.desc)
                .put("value", s.installmentValue)
                .put("total", s.totalValue)
                .put("catId", s.catId)
                .put("subId", s.subId)
                .put("day", day)
                .put("startYm", startYm)
                .put("mode", "parcelada")
                .put("parcels", s.installmentTotal)
                .put("endYm", JSONObject.NULL)
                .put("source", source)
                .put("bank", s.bank)
                .put("layoutId", "generic")
                .put("smsHash", hash)
                .put("smsTs", ts)
                .put("raw", raw)
                .put("from", from)
                .put("pkg", pkg)
                .put("mkey", s.mkey)
            JSONObject()
                .put("op", "upsert")
                .put("col", "recorrentes")
                .put("docId", itemId)
                .put("data", data)
        } else {
            val data = JSONObject()
                .put("id", itemId)
                .put("nativeId", itemId)
                .put("type", "despesa")
                .put("desc", s.desc)
                .put("value", s.value)
                .put("date", s.date)
                .put("catId", s.catId)
                .put("subId", s.subId)
                .put("source", source)
                .put("bank", s.bank)
                .put("smsHash", hash)
                .put("smsTs", ts)
                .put("raw", raw)
                .put("from", from)
                .put("pkg", pkg)
                .put("mkey", s.mkey)
                .put("catAuto", true)
                .put("layoutId", "generic")
            JSONObject()
                .put("op", "upsert")
                .put("col", "lancamentos")
                .put("docId", itemId)
                .put("data", data)
        }

        appendOp(appCtx, opObj)
        triggerAsyncFlush(appCtx)
    }

    fun enqueueDelete(ctx: Context, itemId: String) {
        if (itemId.isBlank()) return
        val appCtx = ctx.applicationContext
        synchronized(this) {
            val sp = appCtx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            val cur = try { JSONArray(sp.getString(KEY_OPS, "[]")) } catch (_: Exception) { JSONArray() }
            val next = JSONArray()
            for (i in 0 until cur.length()) {
                val o = cur.optJSONObject(i) ?: continue
                if (o.optString("docId") != itemId) next.put(o)
            }
            next.put(JSONObject().put("op", "delete").put("docId", itemId))
            sp.edit().putString(KEY_OPS, next.toString()).commit()
        }
        triggerAsyncFlush(appCtx)
    }

    @Synchronized
    private fun appendOp(ctx: Context, op: JSONObject) {
        val sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val cur = try { JSONArray(sp.getString(KEY_OPS, "[]")) } catch (_: Exception) { JSONArray() }
        cur.put(op)
        val trimmed = if (cur.length() > 250) {
            val t = JSONArray()
            for (i in cur.length() - 250 until cur.length()) t.put(cur.get(i))
            t
        } else cur
        sp.edit().putString(KEY_OPS, trimmed.toString()).commit()
    }

    private fun triggerAsyncFlush(ctx: Context) {
        scheduleNetworkJob(ctx)
        executor.execute {
            flushSync(ctx)
        }
    }

    fun flushAsync(ctx: Context, onDone: (Boolean) -> Unit) {
        executor.execute {
            val allDone = flushSync(ctx)
            onDone(allDone)
        }
    }

    private fun scheduleNetworkJob(ctx: Context) {
        try {
            val js = ctx.getSystemService(JobScheduler::class.java) ?: return
            val job = JobInfo.Builder(JOB_ID, ComponentName(ctx, FirestoreSyncJobService::class.java))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setBackoffCriteria(15_000L, JobInfo.BACKOFF_POLICY_EXPONENTIAL)
                .build()
            js.schedule(job)
        } catch (_: Exception) {}
    }

    /** Executa fila pendente de operacoes no Firestore. Retorna true se nao restaram falhas de rede. */
    fun flushSync(ctx: Context): Boolean {
        val sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val apiKey = sp.getString(KEY_API_KEY, "") ?: ""
        val projectId = sp.getString(KEY_PROJECT_ID, "") ?: ""
        val uid = sp.getString(KEY_UID, "") ?: ""
        val refresh = readSecret(ctx, KEY_REFRESH) ?: ""
        if (apiKey.isBlank() || projectId.isBlank() || uid.isBlank() || refresh.isBlank()) {
            return true // Sem login Firebase ainda; WebView sincronizara no primeiro login
        }

        val snapshot: List<JSONObject> = synchronized(this) {
            val arr = try { JSONArray(sp.getString(KEY_OPS, "[]")) } catch (_: Exception) { JSONArray() }
            val list = mutableListOf<JSONObject>()
            for (i in 0 until arr.length()) arr.optJSONObject(i)?.let { list.add(it) }
            list
        }
        if (snapshot.isEmpty()) return true

        var token = getValidIdToken(ctx, apiKey, refresh, forceRefresh = false) ?: return false
        val completedIds = mutableSetOf<String>()
        var allSucceeded = true

        for (op in snapshot) {
            val kind = op.optString("op")
            val docId = op.optString("docId")
            var status = executeOp(projectId, uid, token, op)
            if (status == 401) {
                token = getValidIdToken(ctx, apiKey, refresh, forceRefresh = true) ?: return false
                status = executeOp(projectId, uid, token, op)
            }
            if (status in 200..299 || status == 404) {
                completedIds.add("$kind|$docId")
            } else {
                allSucceeded = false
                break
            }
        }

        if (completedIds.isNotEmpty()) {
            synchronized(this) {
                val cur = try { JSONArray(sp.getString(KEY_OPS, "[]")) } catch (_: Exception) { JSONArray() }
                val rem = JSONArray()
                for (i in 0 until cur.length()) {
                    val o = cur.optJSONObject(i) ?: continue
                    val sig = "${o.optString("op")}|${o.optString("docId")}"
                    if (!completedIds.contains(sig)) rem.put(o)
                }
                sp.edit().putString(KEY_OPS, rem.toString()).commit()
            }
        }
        return allSucceeded
    }

    private fun executeOp(projectId: String, uid: String, idToken: String, op: JSONObject): Int {
        val kind = op.optString("op")
        val docId = URLEncoder.encode(op.optString("docId"), "UTF-8")
        val baseUrl = "https://firestore.googleapis.com/v1/projects/$projectId/databases/(default)/documents/users/$uid"

        return try {
            if (kind == "delete") {
                val c1 = httpRequest("DELETE", "$baseUrl/lancamentos/$docId", idToken, null)
                val c2 = httpRequest("DELETE", "$baseUrl/recorrentes/$docId", idToken, null)
                if (c1 == 401 || c2 == 401) 401 else if ((c1 in 200..299 || c1 == 404) && (c2 in 200..299 || c2 == 404)) 200 else 500
            } else {
                val col = op.optString("col", "lancamentos")
                val data = op.optJSONObject("data") ?: return 400
                val body = toFirestoreDocument(data).toString()
                // HttpURLConnection em algumas versoes do Android nao aceita PATCH direto; X-HTTP-Method-Override: PATCH com POST funciona universalmente nas APIs do Google
                httpRequest("POST", "$baseUrl/$col/$docId", idToken, body, methodOverride = "PATCH")
            }
        } catch (_: Exception) {
            0
        }
    }

    private fun toFirestoreDocument(data: JSONObject): JSONObject {
        val fields = JSONObject()
        val floatKeys = setOf("value", "total")
        val intKeys = setOf("smsTs", "day", "parcels")
        for (k in data.keys()) {
            val v = data.get(k)
            val fv = when {
                v == JSONObject.NULL -> JSONObject().put("nullValue", JSONObject.NULL)
                v is Boolean -> JSONObject().put("booleanValue", v)
                k in intKeys && v is Number -> JSONObject().put("integerValue", v.toLong().toString())
                k in floatKeys && v is Number -> JSONObject().put("doubleValue", v.toDouble())
                v is Int || v is Long -> JSONObject().put("integerValue", (v as Number).toLong().toString())
                v is Number -> JSONObject().put("doubleValue", v.toDouble())
                else -> JSONObject().put("stringValue", v.toString())
            }
            fields.put(k, fv)
        }
        return JSONObject().put("fields", fields)
    }

    private fun getValidIdToken(ctx: Context, apiKey: String, refreshToken: String, forceRefresh: Boolean): String? {
        val sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val now = System.currentTimeMillis()
        if (!forceRefresh) {
            val cached = readSecret(ctx, KEY_ID_TOKEN)
            val exp = sp.getLong(KEY_EXPIRES_AT, 0L)
            if (!cached.isNullOrBlank() && exp - now > 120_000L) return cached
        }
        return try {
            val conn = (URL("https://securetoken.googleapis.com/v1/token?key=${URLEncoder.encode(apiKey, "UTF-8")}").openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 10_000
                readTimeout = 10_000
                doOutput = true
                setRequestProperty("Content-Type", "application/x-www-form-urlencoded")
            }
            val form = "grant_type=refresh_token&refresh_token=${URLEncoder.encode(refreshToken, "UTF-8")}"
            OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { it.write(form) }
            if (conn.responseCode !in 200..299) return null
            val respText = conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
            val json = JSONObject(respText)
            val newIdToken = json.optString("id_token")
            val newRefresh = json.optString("refresh_token").takeIf { it.isNotBlank() } ?: refreshToken
            val expiresIn = json.optLong("expires_in", 3600L)
            if (newIdToken.isBlank()) return null
            sp.edit()
                .putString(KEY_ID_TOKEN, SecretBox.seal(newIdToken))
                .putString(KEY_REFRESH, SecretBox.seal(newRefresh))
                .putLong(KEY_EXPIRES_AT, now + expiresIn * 1000L)
                .commit()
            newIdToken
        } catch (_: Exception) {
            null
        }
    }

    private fun httpRequest(
        method: String,
        urlStr: String,
        idToken: String,
        jsonBody: String?,
        methodOverride: String? = null
    ): Int {
        val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = 10_000
            readTimeout = 10_000
            setRequestProperty("Authorization", "Bearer $idToken")
            if (methodOverride != null) setRequestProperty("X-HTTP-Method-Override", methodOverride)
            if (jsonBody != null) {
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=UTF-8")
            }
        }
        if (jsonBody != null) {
            OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { it.write(jsonBody) }
        }
        val code = conn.responseCode
        try {
            (if (code in 200..299) conn.inputStream else conn.errorStream)?.close()
        } catch (_: Exception) {}
        conn.disconnect()
        return code
    }

    private fun shiftMonth(ym: String, k: Int): String {
        val parts = ym.split("-")
        val y = parts.getOrNull(0)?.toIntOrNull() ?: 2026
        val m = parts.getOrNull(1)?.toIntOrNull() ?: 1
        val totalMonths = y * 12 + (m - 1) + k
        val ny = totalMonths / 12
        val nm = (totalMonths % 12) + 1
        return String.format(Locale.US, "%04d-%02d", ny, nm)
    }
}
