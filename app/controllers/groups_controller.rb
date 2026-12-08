# Groups: named sets of users. Admins make them, rename them, delete them, and
# choose who is in them (GroupUsersController). Nobody else sees them.
class GroupsController < ApplicationController
  before_action :admin_only
  before_action :set_group, only: %i[ show update destroy ]

  def index
    @groups = Group.sorted.left_joins(:group_users).group(:id).select("groups.*, COUNT(group_users.id) AS members_count")
    @group = Group.new
  end

  def show
    @members = @group.group_users.includes(:user).sort_by { |gu| gu.user.display_name.downcase }
  end

  def create
    @group = Group.new(group_params)
    if @group.save
      redirect_to @group, notice: "Group #{@group.name} created."
    else
      redirect_to groups_path, alert: @group.errors.full_messages.to_sentence
    end
  end

  def update
    if @group.update(group_params)
      redirect_to @group, notice: "Renamed to #{@group.name}."
    else
      redirect_to @group, alert: @group.errors.full_messages.to_sentence
    end
  end

  def destroy
    @group.destroy
    redirect_to groups_path, notice: "Group #{@group.name} deleted."
  end

  private
    def set_group
      @group = Group.find(params[:id])
    end

    def group_params
      params.expect(group: [ :name ])
    end
end
