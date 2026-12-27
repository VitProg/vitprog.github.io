import { repairImportedCvAchievements } from '../lib/cv';

export default defineNitroPlugin(() => {
  repairImportedCvAchievements();
});
