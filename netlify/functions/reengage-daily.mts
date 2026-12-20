/** Runs every morning (UTC 12:00 = 7am Eastern). Wakes files whose 90-day snooze has ended. */
export default async () => {
  const base = process.env.URL || process.env.NEXT_PUBLIC_SITE_URL;
  const secret = process.env.CRON_SECRET;
  if (!base || !secret) { console.log("reengage skipped: URL or CRON_SECRET missing"); return; }
  const res = await fetch(`${base.replace(/\/$/, "")}/api/cron/reengage`, { headers: { authorization: `Bearer ${secret}` } });
  console.log("reengage", res.status, await res.text());
};

export const config = { schedule: "0 12 * * *" };
