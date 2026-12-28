import { migrateCvAchievements } from '../lib/cv';

export default defineNitroPlugin(() => {
  migrateCvAchievements();
});
