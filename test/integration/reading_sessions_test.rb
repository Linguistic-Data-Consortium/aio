require "test_helper"

# What a version's page of Act it Out records (ReadingSessionsController), and
# the Cognito token for S3 (CognitoTokenController).
class ReadingSessionsTest < ActionDispatch::IntegrationTest
  PASSWORD = "password123"
  CODE = "PIGS-20261211150000-QX7Z"

  def make_user(admin: false)
    User.create!(email_address: "u#{SecureRandom.hex(4)}@example.com", password: PASSWORD, admin: admin).tap(&:activate)
  end

  def sign_in(user)
    post session_path, params: { email_address: user.email_address, password: PASSWORD }
  end

  def with_audio_storage(mode)
    was = Rails.application.config.x.audio_storage
    Rails.application.config.x.audio_storage = mode
    yield
  ensure
    Rails.application.config.x.audio_storage = was
  end

  def begin_session(version = "a")
    post act_it_out_reading_sessions_path(version), params: { session_code: CODE }, as: :json
    assert_response :success
    ReadingSession.find(response.parsed_body["id"])
  end

  def take_params(**more)
    { page: "yourturn", trial: 1, filename: "QX7Z_#{CODE}_yourturn_trial01.wav", duration: 42.3,
      recorded_at: Time.current.iso8601 }.merge(more)
  end

  setup do
    @group = Group.create!(name: User::ACT_IT_OUT_GROUP)
    @member = make_user
    @group.users << @member
    sign_in @member
  end

  test "Start begins a reading session from her session code, once" do
    rs = begin_session
    assert_equal [ "a", @member, "QX7Z" ], [ rs.version, rs.user, rs.reader_id ]
    assert_equal({ "id" => rs.id, "reader_id" => "QX7Z", "takes" => [], "answers" => [] },
                 response.parsed_body.slice("id", "reader_id", "takes", "answers"))
    assert_equal rs, begin_session, "the same code is the same session"
    assert_equal 1, ReadingSession.count
  end

  test "a bad session code is refused" do
    post act_it_out_reading_sessions_path("a"), params: { session_code: "Reader 1" }, as: :json
    assert_response :unprocessable_entity
  end

  test "by default a take's record is saved, and its audio refused" do
    rs = begin_session
    post act_it_out_reading_session_takes_path(rs), params: take_params, as: :json
    assert_response :success
    take = rs.takes.sole
    assert_equal [ "yourturn", 1, 42.3 ], [ take.page, take.trial, take.duration.to_f ]
    assert_not take.audio.attached?

    post act_it_out_reading_session_takes_path(rs),
         params: take_params(filename: "other.wav", audio: fixture_file_upload_wav)
    assert_response :unprocessable_entity
    assert_equal 1, rs.takes.count
  end

  test "a take sent again is the same take" do
    rs = begin_session
    2.times { post act_it_out_reading_session_takes_path(rs), params: take_params, as: :json }
    assert_response :success
    assert_equal 1, rs.takes.count
  end

  test "with AUDIO_STORAGE local the audio is kept, and plays only for those allowed" do
    with_audio_storage("local") do
      rs = begin_session
      post act_it_out_reading_session_takes_path(rs), params: take_params(audio: fixture_file_upload_wav)
      assert_response :success
      url = response.parsed_body["url"]
      assert_equal act_it_out_reading_session_take_audio_path(rs, take_params[:filename]), url
      # Sent on to a short-lived link of Active Storage's, which serves the WAV.
      get url
      assert_response :redirect
      link = response.location
      get link
      assert_response :success
      assert_equal "RIFF", response.body[0, 4]

      # The link stops working once its time is up.
      travel ReadingSessionsController::AUDIO_LINK_LIFETIME + 1.minute do
        get link
        assert_response :not_found
      end

      delete session_path
      other = make_user
      @group.users << other
      sign_in other
      get url
      assert_response :forbidden
    end
  end

  test "events and answers are kept, and the page carries them on" do
    rs = begin_session
    post act_it_out_reading_session_events_path(rs), as: :json, params: { events: [
      { type: "reader_id_set", detail: "QX7Z", seconds: "0.50", iso: Time.current.iso8601(3) },
      { type: "page_shown", detail: "words", seconds: "1.25", iso: Time.current.iso8601(3) }
    ] }
    assert_response :success
    assert_equal %w[ reader_id_set page_shown ], rs.events.order(:id).pluck(:event_type)

    post act_it_out_reading_session_answers_path(rs), params: { question: "q-refl-1", value: "3" }, as: :json
    post act_it_out_reading_session_answers_path(rs), params: { question: "q-refl-1", value: "4" }, as: :json
    assert_equal({ "q-refl-1" => "4" }, rs.current_answers)

    post act_it_out_reading_session_takes_path(rs), params: take_params, as: :json
    get act_it_out_version_path("a")
    data = JSON.parse(css_select(".act-it-out").first["data-reading-session"])
    assert_equal [ CODE, 1, 2 ], [ data["session_code"], data["takes"].size, data["answers"].size ]
  end

  test "Next Child finishes the reading session, and the page starts afresh" do
    rs = begin_session
    post act_it_out_reading_session_finish_path(rs), as: :json
    assert rs.reload.finished?
    get act_it_out_version_path("a")
    assert_nil css_select(".act-it-out").first["data-reading-session"]
  end

  test "only its account, or an admin, may add to a reading session" do
    rs = begin_session
    delete session_path
    other = make_user
    @group.users << other
    sign_in other
    post act_it_out_reading_session_events_path(rs), params: { events: [ { type: "x", iso: Time.current.iso8601 } ] }, as: :json
    assert_response :forbidden

    delete session_path
    sign_in make_user(admin: true)
    post act_it_out_reading_session_finish_path(rs), as: :json
    assert_response :success
  end

  test "those who may not use Act it Out can't begin a reading session" do
    delete session_path
    sign_in make_user
    post act_it_out_reading_sessions_path("a"), params: { session_code: CODE }, as: :json
    assert_response :forbidden
  end

  # ── a lost sign-in ──────────────────────────────────────────────────────

  test "signed out, what the page sends gets a 401, not a redirect it can't read" do
    rs = begin_session
    delete session_path
    post act_it_out_reading_session_events_path(rs), params: { events: [] }, as: :json
    assert_response :unauthorized
  end

  test "a stale CSRF token gets a 401 from JSON, and Rails' 422 from a form" do
    ActionController::Base.allow_forgery_protection = true
    post act_it_out_reading_sessions_path("a"), params: { session_code: CODE }, as: :json,
         headers: { "X-CSRF-Token" => "stale" }
    assert_response :unauthorized
    assert_equal 0, ReadingSession.count

    delete session_path, params: { authenticity_token: "stale" }
    assert_response :unprocessable_entity
  ensure
    ActionController::Base.allow_forgery_protection = false
  end

  test "the sign-in cookie is aio's own, not the generator's session_id" do
    assert cookies[Authentication::SESSION_COOKIE.to_s].present?
    assert_nil cookies["session_id"]
  end

  test "the S3 token says it isn't configured, by default" do
    post "/token", as: :json
    assert_response :service_unavailable
    assert_match "not configured", response.parsed_body["error"]
  end

  private
    def fixture_file_upload_wav
      Rack::Test::UploadedFile.new(StringIO.new(+"RIFF\\0\\0\\0\\0WAVE"), "audio/wav", original_filename: "take.wav")
    end
end
