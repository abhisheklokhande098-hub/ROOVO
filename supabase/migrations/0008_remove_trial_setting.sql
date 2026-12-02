-- Free provider trials are no longer offered. Remove the obsolete setting.
delete from platform_settings where key = 'trial_days';
