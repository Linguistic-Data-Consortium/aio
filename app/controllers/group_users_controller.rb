# Adding someone to a group, and taking them out. Admin only.
class GroupUsersController < ApplicationController
  before_action :admin_only
  before_action :set_group

  def create
    user = User.find_by(id: params[:user_id])
    return redirect_to(@group, alert: "Choose someone to add.") unless user

    membership = @group.group_users.build(user: user)
    if membership.save
      redirect_to @group, notice: "#{user.display_name} added to #{@group.name}."
    else
      redirect_to @group, alert: "#{user.display_name} #{membership.errors[:user_id].to_sentence}."
    end
  end

  def destroy
    membership = @group.group_users.find(params[:id])
    membership.destroy
    redirect_to @group, notice: "#{membership.user.display_name} removed from #{@group.name}."
  end

  private
    def set_group
      @group = Group.find(params[:group_id])
    end
end
