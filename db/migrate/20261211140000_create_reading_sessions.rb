# Act it Out's records: one child's run through a version (reading_sessions),
# with its recordings (takes), answers and event log. In the place of ugain's
# kit and its TakeList and AnswerList annotations, and its act_it_out_events.
class CreateReadingSessions < ActiveRecord::Migration[8.1]
  def change
    # One child's run through one version, as one of Xin's sessions: from its
    # start screen to Next Child, a reload carrying on the same one. No child's
    # name, for the IRB: only her session code and the reader ID made from it.
    create_table :reading_sessions do |t|
      t.string :version, null: false                  # "a" or "b"
      t.references :user, null: false, foreign_key: true   # the adult account that ran it
      t.string :session_code, null: false              # her session ID: PIGS-<UTC time>-<4 characters>
      t.string :reader_id, null: false                 # those 4 characters, as in ugain
      t.datetime :finished_at                          # null while in progress
      t.timestamps
      t.index :session_code, unique: true
      t.index [ :user_id, :created_at ]
    end

    # One recording: a page, one trial of it. The row is made once the server
    # has the take; its audio is kept only where STORE_AUDIO is set (Take).
    create_table :takes do |t|
      t.references :reading_session, null: false, foreign_key: true
      t.string :page, null: false                      # her recording unit: warmup, listen, yourturn, readagain, questions
      t.integer :trial, null: false                    # 1, 2, …: every try is kept
      t.string :filename, null: false                  # her makeFilename: <reader>_<session>_<page>_trial01.wav
      t.decimal :duration, precision: 10, scale: 2     # seconds
      t.datetime :recorded_at                          # the browser's clock
      t.timestamps
      t.index [ :reading_session_id, :filename ], unique: true
    end

    # One answer given. Only ever added: a changed answer is a new row, and the
    # latest for a question is the one that stands.
    create_table :answers do |t|
      t.references :reading_session, null: false, foreign_key: true
      t.string :question, null: false                  # her question id: q-refl-1, …
      t.string :value, null: false                     # as her buttons send it
      t.datetime :answered_at                          # the browser's clock
      t.timestamps
      t.index [ :reading_session_id, :question, :id ]
    end

    # Her event log: each page, word, story page and question shown, each
    # answer, each recording started and stopped, as her logEvent records them.
    create_table :reading_session_events do |t|
      t.references :reading_session, null: false, foreign_key: true, index: false
      t.string :event_type, null: false                # page_shown, answer, record_start, …
      t.string :detail, null: false, default: ""
      t.decimal :seconds, precision: 10, scale: 2      # since the page loaded, as she counts
      t.datetime :occurred_at, null: false             # the browser's clock
      t.timestamps
      t.index [ :reading_session_id, :id ]
    end
  end
end
