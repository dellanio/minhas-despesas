package com.minhasdespesas.app

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import java.util.concurrent.TimeUnit

/** Verificacao diaria de contas a vencer. O job e persistido: sobrevive a reinicios do aparelho. */
object ReminderScheduler {
    private const val JOB_ID = 9402

    fun update(ctx: Context) {
        val js = ctx.getSystemService(JobScheduler::class.java) ?: return
        if (!AlertPrefs.enabled(ctx, AlertPrefs.REMINDERS)) { js.cancel(JOB_ID); return }
        if (js.getPendingJob(JOB_ID) != null) return
        try {
            js.schedule(
                JobInfo.Builder(JOB_ID, ComponentName(ctx, ReminderJobService::class.java))
                    .setPeriodic(TimeUnit.HOURS.toMillis(24))
                    .setPersisted(true)
                    .build()
            )
        } catch (_: Exception) { }
    }
}

class ReminderJobService : JobService() {
    override fun onStartJob(params: JobParameters): Boolean {
        Thread {
            try { BillReminders.run(applicationContext) } catch (_: Exception) { } finally { jobFinished(params, false) }
        }.start()
        return true
    }

    override fun onStopJob(params: JobParameters): Boolean = true
}
