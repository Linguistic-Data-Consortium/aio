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

  # Her copies aren't in aio's repository, so a fresh clone has none until
  # script/act_it_out/import.sh makes them.
  test "a version whose copies aren't there says how to import them" do
    sign_in make_user(admin: true)
    with_missing_copies([ "vendor/act_it_out/version_a/app.js" ]) do
      get act_it_out_version_path("a")
    end
    assert_response :success
    assert_match "Not set up yet", response.body
    assert_match "vendor/act_it_out/version_a/app.js", response.body
    assert_match "script/act_it_out/import.sh", response.body
    assert_select ".act-it-out", count: 0
  end

  # ActItOutController.missing_copies answers `missing` for the block.
  def with_missing_copies(missing)
    original = ActItOutController.method(:missing_copies)
    ActItOutController.define_singleton_method(:missing_copies) { |_v| missing }
    yield
  ensure
    ActItOutController.define_singleton_method(:missing_copies, original)
  end

  # The version's page itself, where this checkout has the copies.
  def skip_unless_imported(v)
    missing = ActItOutController.missing_copies(v)
    skip "no copies of Version #{v.upcase} here: run script/act_it_out/import.sh" if missing.any?
  end

  test "a version's page runs her code as her page did" do
    skip_unless_imported("b")
    sign_in make_user(admin: true)
    get act_it_out_version_path("b")
    assert_select ".act-it-out.act-it-out-b"
    # Her code runs as on her page: a full load, then aio's host.js and her
    # app.js as plain scripts after her markup.
    assert_select "meta[name=turbo-visit-control][content=reload]"
    # Her audio/<key>.mp3 is the version's own folder in public/.
    assert_select "base[href=?]", "/act_it_out/b/"
    srcs = css_select("script[src]").reject { |s| s["type"] == "module" }.map { |s| s["src"] }
    assert_equal 2, srcs.size, srcs.inspect
    assert_match %r{/act_it_out/host}, srcs[0]
    assert_match %r{/version_b/app}, srcs[1]
  end

  # Her stylesheet is hers exactly, :root and body rules and all, so it's
  # loaded on its own version's page and nowhere else, and that page gets
  # none of aio's other styles.
  test "a version's page loads only her stylesheet for it, and aio's part" do
    skip_unless_imported("a")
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
