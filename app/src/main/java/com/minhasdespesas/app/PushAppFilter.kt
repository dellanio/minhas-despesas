package com.minhasdespesas.app

import android.content.Context
import android.content.Intent
import org.json.JSONArray
import org.json.JSONObject

/** Gerencia a lista de aplicativos ignorados pelo leitor de notificacoes Push. */
object PushAppFilter {
    private const val PREFS = "push_filter"
    private const val KEY_INIT = "initialized"
    private const val KEY_BLOCKED = "blocked_pkgs"
    private const val KEY_SEEN = "seen_apps"

    private val DEFAULT_BLOCKED = setOf(
        "com.whatsapp",
        "com.whatsapp.w4b",
        "org.telegram.messenger",
        "org.telegram.messenger.web",
        "com.instagram.android",
        "com.facebook.orca",
        "com.discord",
        "com.Slack",
        "com.microsoft.teams"
    )

    @Synchronized
    private fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).also { sp ->
        if (!sp.getBoolean(KEY_INIT, false)) {
            sp.edit()
                .putBoolean(KEY_INIT, true)
                .putStringSet(KEY_BLOCKED, HashSet(DEFAULT_BLOCKED))
                .commit()
        }
    }

    @Synchronized
    fun getBlockedSet(ctx: Context): Set<String> =
        HashSet(prefs(ctx).getStringSet(KEY_BLOCKED, emptySet()) ?: emptySet())

    @Synchronized
    fun isBlocked(ctx: Context, pkg: String): Boolean =
        pkg.isNotBlank() && getBlockedSet(ctx).contains(pkg)

    @Synchronized
    fun setBlocked(ctx: Context, pkg: String, blocked: Boolean) {
        if (pkg.isBlank()) return
        val sp = prefs(ctx)
        val cur = HashSet(sp.getStringSet(KEY_BLOCKED, emptySet()) ?: emptySet())
        if (blocked) cur.add(pkg) else cur.remove(pkg)
        sp.edit().putStringSet(KEY_BLOCKED, cur).commit()
    }

    @Synchronized
    fun recordSeenApp(ctx: Context, pkg: String, name: String) {
        if (pkg.isBlank() || pkg == ctx.packageName) return
        val sp = prefs(ctx)
        val obj = try { JSONObject(sp.getString(KEY_SEEN, "{}") ?: "{}") } catch (_: Exception) { JSONObject() }
        obj.put(pkg, name.ifBlank { pkg })
        sp.edit().putString(KEY_SEEN, obj.toString()).apply()
    }

    fun listAppsJson(ctx: Context): String {
        val sp = prefs(ctx)
        val blocked = getBlockedSet(ctx)
        val seenObj = try { JSONObject(sp.getString(KEY_SEEN, "{}") ?: "{}") } catch (_: Exception) { JSONObject() }
        val apps = LinkedHashMap<String, String>()

        // 1. Apps que ja enviaram notificacoes
        for (k in seenObj.keys()) {
            if (k != ctx.packageName) apps[k] = seenObj.optString(k, k)
        }

        // 2. Apps instaladas com icone de launcher
        try {
            val pm = ctx.packageManager
            val mainIntent = Intent(Intent.ACTION_MAIN, null).addCategory(Intent.CATEGORY_LAUNCHER)
            val resolves = pm.queryIntentActivities(mainIntent, 0)
            for (ri in resolves) {
                val pkg = ri.activityInfo?.packageName ?: continue
                if (pkg == ctx.packageName || apps.containsKey(pkg)) continue
                val label = ri.loadLabel(pm)?.toString()?.trim()?.takeIf { it.isNotEmpty() } ?: pkg
                apps[pkg] = label
            }
        } catch (_: Exception) {}

        // 3. Garante nomes amigaveis para bloqueados padrao ainda nao instalados/vistos se estiverem bloqueados
        val knownNames = mapOf(
            "com.whatsapp" to "WhatsApp",
            "com.whatsapp.w4b" to "WhatsApp Business",
            "org.telegram.messenger" to "Telegram",
            "com.instagram.android" to "Instagram",
            "com.facebook.orca" to "Messenger",
            "com.discord" to "Discord",
            "com.Slack" to "Slack",
            "com.microsoft.teams" to "Microsoft Teams"
        )
        for (b in blocked) {
            if (!apps.containsKey(b) && knownNames.containsKey(b)) {
                apps[b] = knownNames[b]!!
            }
        }

        val sorted = apps.entries.sortedWith(
            compareByDescending<Map.Entry<String, String>> { seenObj.has(it.key) }
                .thenByDescending { blocked.contains(it.key) }
                .thenBy { it.value.lowercase() }
        )

        val out = JSONArray()
        for ((pkg, name) in sorted) {
            out.put(
                JSONObject()
                    .put("pkg", pkg)
                    .put("name", name)
                    .put("blocked", blocked.contains(pkg))
                    .put("seen", seenObj.has(pkg))
            )
        }
        return out.toString()
    }
}
