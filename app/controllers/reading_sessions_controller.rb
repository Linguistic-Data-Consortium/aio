# What a version's page of Act it Out records, as JSON from
# app/javascript/act_it_out/server.js: a reading session begun, its takes,
# events and answers, and its finish. And a take's audio, where it's kept here
# (AUDIO_STORAGE=local), for the review page.
#
# For those who may use Act it Out. A reading session is added to only by the
# account that ran it, or an admin.
class ReadingSessionsController < ApplicationController
  include ActiveStorage::SetCurrent   # so Active Storage can make the audio's link
  before_action :require_act_it_out
  before_action :set_reading_session, except: :create

  # Begin a reading session with her session code. Again with the same code,
  # the same one: a Start pressed twice, or after a dropped answer.
  def create
    sessions = Current.user.reading_sessions.where(version: params[:version])
    rs = sessions.find_by(session_code: params[:session_code]) ||
         sessions.create!(session_code: params[:session_code])
    render json: rs.for_page(url_for_audio: method(:audio_url_for))
  rescue ActiveRecord::RecordInvalid => e
    render json: { errors: e.record.errors.full_messages }, status: :unprocessable_entity
  end

  # A take's record, with its audio (local) or S3 key (s3). Sent again, as
  # after a reload, it's the same take: the first one stands.
  def takes
    take = @reading_session.takes.find_or_initialize_by(filename: params[:filename])
    if take.new_record?
      take.assign_attributes(params.permit(:page, :trial, :duration, :recorded_at, :s3_key))
      take.audio.attach(params[:audio]) if params[:audio].present?
      unless take.save
        return render(json: { errors: take.errors.full_messages }, status: :unprocessable_entity)
      end
    end
    render json: { filename: take.filename, url: (audio_url_for(take) if take.audio.attached?) }
  end

  # Her event log, as events.js sends it: [{ type, detail, seconds, iso }].
  def events
    rows = Array(params.require(:events)).map do |e|
      e = e.permit(:type, :detail, :seconds, :iso)
      @reading_session.events.new(event_type: e[:type], detail: e[:detail].to_s, seconds: e[:seconds], occurred_at: e[:iso])
    end
    if rows.all?(&:valid?)
      ReadingSessionEvent.transaction { rows.each(&:save!) }
      render json: { ok: rows.length }
    else
      render json: { errors: rows.reject(&:valid?).flat_map { |r| r.errors.full_messages }.uniq }, status: :unprocessable_entity
    end
  end

  def answers
    answer = @reading_session.answers.new(params.permit(:question, :value, :answered_at))
    if answer.save
      render json: { ok: true }
    else
      render json: { errors: answer.errors.full_messages }, status: :unprocessable_entity
    end
  end

  # Next Child.
  def finish
    @reading_session.finish!
    render json: { ok: true }
  end

  # A take's audio kept here, to play on the review page. This checks who's
  # asking (set_reading_session), then sends them on to a link of Active
  # Storage's that works for AUDIO_LINK_LIFETIME: the file streams from storage
  # rather than through Ruby, and a link that gets out soon stops working.
  # Active Storage's lasting links, which anyone holding one could open, are
  # never given out: these are children's recordings.
  AUDIO_LINK_LIFETIME = 5.minutes

  def audio
    take = @reading_session.takes.find_by!(filename: params[:filename])
    return head(:not_found) unless take.audio.attached?
    redirect_to take.audio.url(expires_in: AUDIO_LINK_LIFETIME, disposition: :inline), allow_other_host: true
  end

  private
    def set_reading_session
      @reading_session = ReadingSession.find(params[:id])
      head :forbidden unless @reading_session.user_id == Current.user.id || Current.user.admin?
    end

    def require_act_it_out
      return if Current.user.act_it_out?
      respond_to do |format|
        format.json { head :forbidden }
        format.any { redirect_to root_path, alert: "Not authorised." }
      end
    end

    def audio_url_for(take)
      act_it_out_reading_session_take_audio_path(take.reading_session_id, take.filename)
    end
end
