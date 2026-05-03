import scheduler from 'adonisjs-scheduler/services/main'

/**
 * Arquitectura single-source-of-truth:
 * - El bridge corre como proceso dedicado: `node ace bridge:run`.
 * - Se eliminan tareas heredadas de sync bidireccional Local <-> Public.
 */
void scheduler
