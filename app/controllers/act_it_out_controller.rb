# Act it Out: Xin Wei's (github: xweidp) reading pilot, The Three Little Pigs,
# in two versions. For now these are only its container pages: the choice of
# version, and a splash page where each version will go. The tool itself is
# still to be copied in.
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

  # Where a version will run. A splash page until the tool comes over.
  def show
    @letter = params[:version]
    @version = VERSIONS.fetch(@letter)
  end

  private
    def require_act_it_out
      return if Current.user.act_it_out?
      redirect_to root_path, alert: "Not authorised."
    end
end
