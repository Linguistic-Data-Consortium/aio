# Where a take's audio is in S3, when AUDIO_STORAGE is s3: s3://<bucket>/<key>.
class AddS3KeyToTakes < ActiveRecord::Migration[8.1]
  def change
    add_column :takes, :s3_key, :string
  end
end
