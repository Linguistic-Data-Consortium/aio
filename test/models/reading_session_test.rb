require "test_helper"

# Act it Out's records: reading sessions, their takes, answers and event log,
# and who may use the further features (the Reading Passage Admins).
class ReadingSessionTest < ActiveSupport::TestCase
  CODE = "PIGS-20261211140000-AB12"

  def make_user(admin: false)
    User.create!(email_address: "u#{SecureRandom.hex(4)}@example.com", password: "password123", admin: admin).tap(&:activate)
  end

  def make_session(**attrs)
    ReadingSession.create!({ version: "a", user: make_user, session_code: CODE }.merge(attrs))
  end

  def with_audio_storage(mode)
    was = Rails.application.config.x.audio_storage
    Rails.application.config.x.audio_storage = mode
    yield
  ensure
    Rails.application.config.x.audio_storage = was
  end

  # ── reading sessions ────────────────────────────────────────────────────

  test "the reader ID is the session code's last four characters, as in ugain" do
    assert_equal "AB12", make_session.reader_id
  end

  test "only versions a and b, only her session codes, each once" do
    assert_not ReadingSession.new(version: "c", user: make_user, session_code: CODE).valid?
    assert_not ReadingSession.new(version: "a", user: make_user, session_code: "Reader 1").valid?
    make_session
    assert_not ReadingSession.new(version: "b", user: make_user, session_code: CODE).valid?
  end

  test "a session is in progress until finished" do
    s = make_session
    assert_includes ReadingSession.in_progress, s
    s.finish!
    assert s.finished?
    assert_includes ReadingSession.finished, s
  end

  # ── takes, and whether their audio is kept ──────────────────────────────

  test "a take records its page, trial and file name, each file name once" do
    s = make_session
    s.takes.create!(page: "yourturn", trial: 1, filename: "AB12_#{CODE}_yourturn_trial01.wav", duration: 12.5)
    assert_not s.takes.new(page: "yourturn", trial: 2, filename: "AB12_#{CODE}_yourturn_trial01.wav").valid?
    assert_not s.takes.new(page: "lobby", trial: 1, filename: "x.wav").valid?
    assert_not s.takes.new(page: "listen", trial: 0, filename: "y.wav").valid?
  end

  test "by default no audio is stored" do
    assert_equal "none", Rails.application.config.x.audio_storage
    with_audio_storage("none") do
      take = make_session.takes.new(page: "listen", trial: 1, filename: "a.wav")
      take.audio.attach(io: StringIO.new("RIFF"), filename: "a.wav", content_type: "audio/wav")
      assert_not take.valid?
      assert_match "AUDIO_STORAGE", take.errors[:audio].to_sentence
      assert_not take.save
      assert_equal 0, ActiveStorage::Blob.count
    end
  end

  test "with AUDIO_STORAGE local, a take keeps its audio" do
    with_audio_storage("local") do
      take = make_session.takes.new(page: "listen", trial: 1, filename: "a.wav")
      take.audio.attach(io: StringIO.new("RIFF"), filename: "a.wav", content_type: "audio/wav")
      assert take.save
      assert take.reload.audio.attached?
    end
  end

  test "an S3 key only where AUDIO_STORAGE is s3" do
    s = make_session
    with_audio_storage("none") do
      assert_not s.takes.new(page: "listen", trial: 1, filename: "a.wav", s3_key: "s3://bucket/a.wav").valid?
    end
    with_audio_storage("s3") do
      assert s.takes.new(page: "listen", trial: 1, filename: "a.wav", s3_key: "s3://bucket/a.wav").valid?
      assert_not s.takes.new(page: "listen", trial: 1, filename: "b.wav", s3_key: "not-a-key").valid?
    end
  end

  # ── answers and events ──────────────────────────────────────────────────

  test "the latest answer to a question is the one that stands, and the rest are kept" do
    s = make_session
    s.answers.create!(question: "q-refl-1", value: "2")
    s.answers.create!(question: "q-refl-2", value: "5")
    s.answers.create!(question: "q-refl-1", value: "4")
    assert_equal({ "q-refl-1" => "4", "q-refl-2" => "5" }, s.current_answers)
    assert_equal 3, s.answers.count
  end

  test "deleting a session deletes its takes, answers and events" do
    s = make_session
    s.takes.create!(page: "listen", trial: 1, filename: "a.wav")
    s.answers.create!(question: "q-refl-1", value: "3")
    s.events.create!(event_type: "page_shown", detail: "words", seconds: 1.5, occurred_at: Time.current)
    s.destroy
    assert_equal [ 0, 0, 0 ], [ Take.count, Answer.count, ReadingSessionEvent.count ]
  end

  test "an account that ran sessions can't be deleted with them still there" do
    s = make_session
    assert_not s.user.destroy
    assert ReadingSession.exists?(s.id)
  end

  # ── the Reading Passage Admins ──────────────────────────────────────────

  test "members of Reading Passage Admins, and admins, may use the further features" do
    group = Group.create!(name: User::READING_PASSAGE_ADMINS)
    member, admin, other = make_user, make_user(admin: true), make_user
    group.users << member

    assert member.reading_passage_admin?
    assert member.reading_passage_data?
    assert_not admin.reading_passage_admin?, "being an admin doesn't make you a member"
    assert admin.reading_passage_data?
    assert_not other.reading_passage_data?
  end
end
