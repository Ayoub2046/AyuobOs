import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { writeRateLimit } from '../middleware/rateLimit.js';
import { profileRouter } from './profile.routes.js';
import { adminRouter } from './admin.routes.js';
import { projectsRouter, milestonesRouter, goalMilestonesRouter } from './projects.routes.js';
import { tasksRouter, subtasksRouter } from './tasks.routes.js';
import {
  calendarRouter, goalsRouter, learningPathsRouter, coursesRouter,
  learningSessionsRouter, skillsRouter, researchProjectsRouter, papersRouter,
  experimentsRouter, notesRouter, clientsRouter, transactionsRouter,
  focusRouter, achievementsRouter,
} from './resources.routes.js';
import {
  notificationsRouter, analyticsRouter, reportsRouter, searchRouter,
  githubRouter, activityRouter,
} from './misc.routes.js';
import { importRouter } from './import.routes.js';
import { recycleBinRouter } from './recycleBin.routes.js';
import { trackerRouter } from './tracker.routes.js';
import { universityRouter } from './university.routes.js';

export const apiRouter = Router();

// JWT verification + owner authorization happen once for the entire API.
apiRouter.use(requireAuth);
apiRouter.use((req, res, next) => {
  if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method)) return writeRateLimit(req, res, next);
  next();
});

apiRouter.use('/profile', profileRouter);
apiRouter.use('/admin', adminRouter);
apiRouter.use('/projects', projectsRouter);
apiRouter.use('/milestones/goals', goalMilestonesRouter);
apiRouter.use('/milestones', milestonesRouter);
apiRouter.use('/tasks', tasksRouter);
apiRouter.use('/subtasks', subtasksRouter);
apiRouter.use('/calendar', calendarRouter);
apiRouter.use('/goals', goalsRouter);
apiRouter.use('/learning/paths', learningPathsRouter);
apiRouter.use('/learning/courses', coursesRouter);
apiRouter.use('/learning/sessions', learningSessionsRouter);
apiRouter.use('/learning/skills', skillsRouter);
apiRouter.use('/research/projects', researchProjectsRouter);
apiRouter.use('/research/papers', papersRouter);
apiRouter.use('/research/experiments', experimentsRouter);
apiRouter.use('/notes', notesRouter);
apiRouter.use('/focus', focusRouter);
apiRouter.use('/business/clients', clientsRouter);
apiRouter.use('/business/transactions', transactionsRouter);
apiRouter.use('/analytics', analyticsRouter);
apiRouter.use('/reports', reportsRouter);
apiRouter.use('/notifications', notificationsRouter);
apiRouter.use('/achievements', achievementsRouter);
apiRouter.use('/search', searchRouter);
apiRouter.use('/github', githubRouter);
apiRouter.use('/activity', activityRouter);
apiRouter.use('/import', importRouter);
apiRouter.use('/recycle-bin', recycleBinRouter);
apiRouter.use('/tracker', trackerRouter);
apiRouter.use('/university', universityRouter);
