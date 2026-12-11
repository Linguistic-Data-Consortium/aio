require "test_helper"

# Act it Out's container pages, for the Act It Out Test group and admins.
class ActItOutTest < ActionDispatch::IntegrationTest
  PASSWORD = "password123"

  def make_user(admin: false)
    User.create!(email_address: "u#{SecureRandom.hex(4)}@example.com", password: PASSWORD, admin: admin).tap(&:activate)
  end

  def sign_in(user)
    post session_path, params: { email_address: user.email_address, password: PASSWORD }
  end

  setup do
    @group = Group.create!(name: User::ACT_IT_OUT_GROUP)
  end

  test "a group member gets the Act it Out card, the versions, and each version's page" do
    member = make_user
    @group.users << member
    sign_in member

    get root_path
    assert_select "a.card[href=?]", act_it_out_path
    assert_select "a.card[href=?]", dashboard_path, count: 0

    get act_it_out_path
    assert_response :success
    assert_select "a.card[href=?]", act_it_out_version_path("a")
    assert_select "a.card[href=?]", act_it_out_version_path("b")

    get act_it_out_version_path("b")
    assert_response :success
  end

  test "a version's page runs her code as her page did" do
    sign_in make_user(admin: true)
    get act_it_out_version_path("b")
    assert_select ".act-it-out.act-it-out-b"
    # A full load each visit; her app.js built by Vite into this version's
    # entry point, act_it_out_b.
    assert_select "meta[name=turbo-visit-control][content=reload]"
    srcs = css_select("script[type=module][src]").map { |s| s["src"] }
    assert srcs.any? { |src| src.include?("act_it_out_b") }, srcs.inspect
    # Her audio/<key>.mp3 is the version's own folder in public/.
    assert_select "base[href=?]", "/act_it_out/b/"
    # What aio's modules read: the version, and audio kept nowhere by default.
    assert_select ".act-it-out[data-version=b][data-audio-storage=none]"
    assert_select "meta[name=s3-available][content=false]"
  end

  # Her stylesheet is hers exactly, :root and body rules and all, so it's
  # loaded on its own version's page and nowhere else, and that page gets
  # none of aio's other styles.
  test "a version's page loads only her stylesheet for it, and aio's part" do
    sign_in make_user(admin: true)
    get act_it_out_version_path("a")
    hrefs = css_select("link[rel=stylesheet]").map { |l| l["href"] }
    assert hrefs.any? { |h| h.include?("/version_a/styles") }, hrefs.inspect
    assert hrefs.any? { |h| h.include?("/act_it_out") && !h.include?("/version_") }, hrefs.inspect
    assert_equal 2, hrefs.size, hrefs.inspect

    get act_it_out_path
    hrefs = css_select("link[rel=stylesheet]").map { |l| l["href"] }
    assert hrefs.none? { |h| h.include?("/version_") }, hrefs.inspect
    assert hrefs.any? { |h| h.include?("/cards") }, hrefs.inspect
  end

  test "membership is by the group's name, ignoring case" do
    @group.update!(name: User::ACT_IT_OUT_GROUP.downcase)
    member = make_user
    @group.users << member
    assert member.act_it_out?
  end

  test "an admin gets both cards, and the dashboard" do
    sign_in make_user(admin: true)
    get root_path
    assert_select "a.card[href=?]", act_it_out_path
    assert_select "a.card[href=?]", dashboard_path
    get act_it_out_path
    assert_response :success
    get dashboard_path
    assert_select "a[href=?]", groups_path
  end

  test "anyone else is kept out" do
    other = make_user
    Group.create!(name: "Something else").users << other
    sign_in other

    get root_path
    assert_select "a.card", count: 0
    [ act_it_out_path, act_it_out_version_path("a"), dashboard_path ].each do |path|
      get path
      assert_redirected_to root_path
    end
  end

  test "signed out, it asks you to sign in" do
    get act_it_out_path
    assert_redirected_to new_session_path
  end

  test "only versions A and B exist" do
    sign_in make_user(admin: true)
    get "/act_it_out/c"
    assert_response :not_found
  end
end
