const TOUR_STORAGE_KEY = 'vayu_sethu_tour_done_v1';

export function hasCompletedVayuTour(): boolean {
  try {
    return localStorage.getItem(TOUR_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function markVayuTourCompleted(done = true): void {
  try {
    if (done) localStorage.setItem(TOUR_STORAGE_KEY, 'true');
    else localStorage.removeItem(TOUR_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
