// Act it Out's entry, on a version's page. Her app.js, "act_it_out/app" (each
// version's page pins it to its own copy, ActItOutController#show), runs first:
// imported here, it runs top to bottom, as on her page, importing what aio
// provides in place of the parts it handles itself. Then aio's parts start,
// as ugain's host started them once her code had run.

import "act_it_out/app";
import { load } from "act_it_out/server";
import { start as start_events } from "act_it_out/events";
import { start as start_answers } from "act_it_out/answers";
import { start as start_review } from "act_it_out/review";
import { start as start_recording } from "act_it_out/recording";

load();
start_events();
start_answers();
start_review();
start_recording();
