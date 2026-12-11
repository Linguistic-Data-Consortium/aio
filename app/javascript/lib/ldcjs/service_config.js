// What aws_helper.js asks of ugain's service_config.js: whether this page can
// reach S3. aio's own, in place of ugain's, which also names LDC's speech
// services and guidelines, which aio has no use for.
//
// The page says so in a meta tag (ActItOutController#show, from AUDIO_STORAGE
// and the Cognito settings), as ugain's layout does. Absent means false, the
// safe direction: an instance not set up for S3 stays away from /token.
export function s3_configured(){
    const el = typeof document !== 'undefined' && document.querySelector('meta[name="s3-available"]');
    return !!el && el.content === 'true';
}
