# Act it Out: Xin Wei's (github: xweidp) reading pilot, The Three Little Pigs,
# in two versions: the choice of version, and each version's page. The pages
# are stubs for now, with the shape the tool will have; Xin's code is still to
# be copied in.
#
# For members of the Act It Out Test group, and admins (User#act_it_out?).
class ActItOutController < ApplicationController
  before_action :require_act_it_out

  VERSIONS = {
    "a" => { title: "Version A", description: "The Wolf's monologue, read solo" },
    "b" => { title: "Version B", description: "A reader's-theater script, taking turns" }
  }.freeze

  # The choice of version.
  def index
  end

  # A version of the tool: its own page (act_it_out/version_a, version_b),
  # with the code and styles both share.
  def show
    # Only her stylesheet for this version, exactly as she wrote it, and
    # aio's own part: not the rest of aio's styles, which would reach into
    # her markup, nor hers anywhere else.
    @stylesheets = [ "version_#{params[:version]}/styles", "act_it_out" ]
    render "version_#{params[:version]}"
  end

  private
    def require_act_it_out
      return if Current.user.act_it_out?
      redirect_to root_path, alert: "Not authorised."
    end
end
