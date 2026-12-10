package com.minhasdespesas.app

import android.app.job.JobParameters
import android.app.job.JobService

/** Garante o reenvio das despesas em background assim que houver conexao de rede disponivel. */
class FirestoreSyncJobService : JobService() {
    override fun onStartJob(params: JobParameters?): Boolean {
        FirestoreBgSync.flushAsync(applicationContext) { allDone ->
            jobFinished(params, !allDone)
        }
        return true
    }

    override fun onStopJob(params: JobParameters?): Boolean = true
}
