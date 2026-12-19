-- Feed posts are written in their own run (edge function bots, action=post) every 2 minutes, so a long draft + judge
-- loop never gets cut off inside the regular tick. Already live since 2026-12-19; same job name, so re-running is safe.
select cron.schedule('shipyard-bots-post', '*/2 * * * *', $$select public._bots_call('post')$$);
