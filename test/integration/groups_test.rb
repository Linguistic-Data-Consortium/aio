require "test_helper"

# Groups are an admin's tool: named sets of users, with no predetermined ones.
# A user who is not an admin and in no group is a basic user, and none of this
# is visible to them.
class GroupsTest < ActionDispatch::IntegrationTest
  PASSWORD = "password123"

  def make_user(admin: false, name: nil)
    User.create!(email_address: "u#{SecureRandom.hex(4)}@example.com", name: name,
                 password: PASSWORD, admin: admin).tap(&:activate)
  end

  def sign_in(user)
    post session_path, params: { email_address: user.email_address, password: PASSWORD }
  end

  setup do
    @admin = make_user(admin: true)
    sign_in @admin
  end

  test "there are no groups until an admin makes one" do
    get groups_path
    assert_response :success
    assert_match "no groups yet", response.body
    assert_equal 0, Group.count
  end

  test "an admin creates, renames and deletes a group" do
    post groups_path, params: { group: { name: "Readers" } }
    group = Group.find_by!(name: "Readers")
    assert_redirected_to group_path(group)

    patch group_path(group), params: { group: { name: "Pilot readers" } }
    assert_equal "Pilot readers", group.reload.name

    delete group_path(group)
    assert_redirected_to groups_path
    assert_not Group.exists?(group.id)
  end

  test "group names are unique regardless of case" do
    Group.create!(name: "Readers")
    post groups_path, params: { group: { name: "readers" } }
    assert_equal 1, Group.count
    follow_redirect!
    assert_match "already been taken", response.body
  end

  test "an admin adds and removes a member" do
    group = Group.create!(name: "Readers")
    alice = make_user(name: "alice")

    get group_path(group)
    assert_match "alice", response.body # offered as a candidate

    post group_members_path(group), params: { user_id: alice.id }
    assert group.member?(alice)
    get account_path # admin's own page is unaffected
    sign_in alice
    get account_path
    assert_match "Readers", response.body

    sign_in @admin
    membership = group.group_users.find_by!(user: alice)
    delete group_member_path(group, membership)
    assert_not group.member?(alice)
    assert alice.reload.persisted?
  end

  test "adding someone twice is refused, not an error" do
    group = Group.create!(name: "Readers")
    alice = make_user
    group.users << alice
    post group_members_path(group), params: { user_id: alice.id }
    assert_equal 1, group.group_users.count
    follow_redirect!
    assert_match "already a member", response.body
  end

  test "deleting a group or a user removes their memberships" do
    group = Group.create!(name: "Readers")
    alice = make_user
    group.users << alice
    alice.destroy
    assert_equal 0, GroupUser.count

    bob = make_user
    group.users << bob
    group.destroy
    assert_equal 0, GroupUser.count
    assert bob.reload.persisted?
  end

  test "a basic user cannot see or change groups" do
    group = Group.create!(name: "Readers")
    basic = make_user
    sign_in basic

    [ -> { get groups_path }, -> { get group_path(group) },
      -> { post groups_path, params: { group: { name: "Mine" } } },
      -> { post group_members_path(group), params: { user_id: basic.id } },
      -> { delete group_path(group) } ].each do |request|
      request.call
      assert_redirected_to root_path
    end
    assert_equal [ "Readers" ], Group.pluck(:name)
    assert_not group.member?(basic)

    get root_path
    assert_no_match "Groups", response.body
  end
end
