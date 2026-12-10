#!/bin/sh

A="$HOME/github/act_it_out/version_a_control_solo_reading"
node script/act_it_out/html.js "$A" > app/views/act_it_out/_version_a_body.html.erb
mkdir -p vendor/act_it_out/version_a
cp "$A/styles.css" vendor/act_it_out/version_a/styles.css
node script/act_it_out/js.js "$A" > vendor/act_it_out/version_a/app.js
mkdir -p public/act_it_out/a
cp -R "$A/audio" public/act_it_out/a/

B="$HOME/github/act_it_out/version_b_treatment_turn_taking"
node script/act_it_out/html.js "$B" > app/views/act_it_out/_version_b_body.html.erb
mkdir -p vendor/act_it_out/version_b
cp "$B/styles.css" vendor/act_it_out/version_b/styles.css
node script/act_it_out/js.js "$B" > vendor/act_it_out/version_b/app.js
mkdir -p public/act_it_out/b
cp -R "$B/audio" public/act_it_out/b/
