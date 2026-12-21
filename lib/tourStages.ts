/**
 * Where tours fit in the buy and rent journeys. Both have the same shape:
 *   0 profile, 1 Schedule tours, 2 Looking at homes (or rentals), 3 Offer (or Application), then under contract / approved.
 * The tour button stays until stage 4 (under contract, or approved). Reminder emails stop at the same point.
 */
export const TOUR_JOURNEYS = ["buy", "rent"] as const;
export const isTourJourney = (j: string) => (TOUR_JOURNEYS as readonly string[]).includes(j);
export const STAGE_SCHEDULE = 1;
export const STAGE_LOOKING = 2;
/** Highest stage that still shows the schedule-a-tour button. */
export const LAST_BUTTON_STAGE = 3;
/** Highest stage that still gets the every-14-days reminder email (through Offer / Application). */
export const LAST_REMINDER_STAGE = 3;
