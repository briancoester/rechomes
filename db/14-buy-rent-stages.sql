-- Buy and rent journeys got new stages (profile, Schedule tours, Looking at homes, ...). Move existing files to the matching stage.
update files set stage_index = case stage_index when 0 then 0 when 1 then 1 when 2 then 1 when 3 then 2 else stage_index - 1 end where journey = 'buy';
update files set stage_index = case stage_index when 0 then 0 when 1 then 1 when 2 then 2 when 3 then 2 else stage_index - 1 end where journey = 'rent';
