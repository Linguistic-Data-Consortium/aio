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
    v = params[:version]
    # Her copies aren't in aio's repository: whoever installs it makes them
    # with script/act_it_out/import.sh, and commits them in theirs if they
    # want. Until they're there, say so rather than fail.
    @missing = self.class.missing_copies(v)
    return render(:not_imported) if @missing.any?

    # Only her stylesheet for this version, exactly as she wrote it, and
    # aio's own part: not the rest of aio's styles, which would reach into
    # her markup, nor hers anywhere else.
    @stylesheets = [ "version_#{v}/styles", "act_it_out" ]
    render "version_#{v}"
  end

  # What of a version's copies of her files this installation lacks: none
  # once script/act_it_out/import.sh has made them. A copy on disk that the
  # assets can't find yet means the server started before vendor/act_it_out
  # existed, and needs a restart. Her audio isn't here: without it, her code
  # uses the browser's voice.
  def self.missing_copies(v)
    missing = []
    partial = "app/views/act_it_out/_version_#{v}_body.html.erb"
    missing << partial unless Rails.root.join(partial).exist?
    %w[ styles.css app.js ].each do |file|
      path = "vendor/act_it_out/version_#{v}/#{file}"
      if !Rails.root.join(path).exist?
        missing << path
      elsif !Rails.application.assets.load_path.find("version_#{v}/#{file}")
        missing << "#{path} (there, but the server needs restarting to serve it)"
      end
    end
    missing
  end

  private
    def require_act_it_out
      return if Current.user.act_it_out?
      redirect_to root_path, alert: "Not authorised."
    end
end
