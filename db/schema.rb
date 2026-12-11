# This file is auto-generated from the current state of the database. Instead
# of editing this file, please use the migrations feature of Active Record to
# incrementally modify your database, and then regenerate this schema definition.
#
# This file is the source Rails uses to define your schema when running `bin/rails
# db:schema:load`. When creating a new database, `bin/rails db:schema:load` tends to
# be faster and is potentially less error prone than running all of your
# migrations from scratch. Old migrations may fail to apply correctly if those
# migrations use external dependencies or application code.
#
# It's strongly recommended that you check this file into your version control system.

ActiveRecord::Schema[8.1].define(version: 2026_12_11_160000) do
  create_table "active_storage_attachments", force: :cascade do |t|
    t.string "name", null: false
    t.string "record_type", null: false
    t.bigint "record_id", null: false
    t.bigint "blob_id", null: false
    t.datetime "created_at", null: false
    t.index ["blob_id"], name: "index_active_storage_attachments_on_blob_id"
    t.index ["record_type", "record_id", "name", "blob_id"], name: "index_active_storage_attachments_uniqueness", unique: true
  end

  create_table "active_storage_blobs", force: :cascade do |t|
    t.string "key", null: false
    t.string "filename", null: false
    t.string "content_type"
    t.text "metadata"
    t.string "service_name", null: false
    t.bigint "byte_size", null: false
    t.string "checksum"
    t.datetime "created_at", null: false
    t.index ["key"], name: "index_active_storage_blobs_on_key", unique: true
  end

  create_table "active_storage_variant_records", force: :cascade do |t|
    t.bigint "blob_id", null: false
    t.string "variation_digest", null: false
    t.index ["blob_id", "variation_digest"], name: "index_active_storage_variant_records_uniqueness", unique: true
  end

  create_table "answers", force: :cascade do |t|
    t.integer "reading_session_id", null: false
    t.string "question", null: false
    t.string "value", null: false
    t.datetime "answered_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["reading_session_id", "question", "id"], name: "index_answers_on_reading_session_id_and_question_and_id"
    t.index ["reading_session_id"], name: "index_answers_on_reading_session_id"
  end

  create_table "group_users", force: :cascade do |t|
    t.integer "group_id", null: false
    t.integer "user_id", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["group_id", "user_id"], name: "index_group_users_on_group_id_and_user_id", unique: true
    t.index ["group_id"], name: "index_group_users_on_group_id"
    t.index ["user_id"], name: "index_group_users_on_user_id"
  end

  create_table "groups", force: :cascade do |t|
    t.string "name", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["name"], name: "index_groups_on_name", unique: true
  end

  create_table "reading_session_events", force: :cascade do |t|
    t.integer "reading_session_id", null: false
    t.string "event_type", null: false
    t.string "detail", default: "", null: false
    t.decimal "seconds", precision: 10, scale: 2
    t.datetime "occurred_at", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["reading_session_id", "id"], name: "index_reading_session_events_on_reading_session_id_and_id"
  end

  create_table "reading_sessions", force: :cascade do |t|
    t.string "version", null: false
    t.integer "user_id", null: false
    t.string "session_code", null: false
    t.string "reader_id", null: false
    t.datetime "finished_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["session_code"], name: "index_reading_sessions_on_session_code", unique: true
    t.index ["user_id", "created_at"], name: "index_reading_sessions_on_user_id_and_created_at"
    t.index ["user_id"], name: "index_reading_sessions_on_user_id"
  end

  create_table "sessions", force: :cascade do |t|
    t.integer "user_id", null: false
    t.string "ip_address"
    t.string "user_agent"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["user_id"], name: "index_sessions_on_user_id"
  end

  create_table "takes", force: :cascade do |t|
    t.integer "reading_session_id", null: false
    t.string "page", null: false
    t.integer "trial", null: false
    t.string "filename", null: false
    t.decimal "duration", precision: 10, scale: 2
    t.datetime "recorded_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "s3_key"
    t.index ["reading_session_id", "filename"], name: "index_takes_on_reading_session_id_and_filename", unique: true
    t.index ["reading_session_id"], name: "index_takes_on_reading_session_id"
  end

  create_table "users", force: :cascade do |t|
    t.string "name"
    t.string "email_address", null: false
    t.string "password_digest", null: false
    t.boolean "activated", default: false
    t.datetime "activated_at"
    t.string "activation_digest"
    t.boolean "admin", default: false
    t.datetime "confirmed_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.datetime "invite_sent_at"
    t.integer "invite_sent_by_id"
    t.datetime "recovery_issued_at"
    t.index ["email_address"], name: "index_users_on_email_address", unique: true
    t.index ["invite_sent_by_id"], name: "index_users_on_invite_sent_by_id"
  end

  add_foreign_key "active_storage_attachments", "active_storage_blobs", column: "blob_id"
  add_foreign_key "active_storage_variant_records", "active_storage_blobs", column: "blob_id"
  add_foreign_key "answers", "reading_sessions"
  add_foreign_key "group_users", "groups"
  add_foreign_key "group_users", "users"
  add_foreign_key "reading_session_events", "reading_sessions"
  add_foreign_key "reading_sessions", "users"
  add_foreign_key "sessions", "users"
  add_foreign_key "takes", "reading_sessions"
  add_foreign_key "users", "users", column: "invite_sent_by_id", on_delete: :nullify
end
