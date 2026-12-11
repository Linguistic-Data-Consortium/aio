// Act it Out's S3, for the takes, where AUDIO_STORAGE is s3. From ugain's
// act_it_out/s3.js. Loaded only then (recording.js and review.js import it
// when needed): it needs the AWS SDK.
//
// Each take uploads to s3://<bucket>/<prefix><file> (recording.js), and is
// played back from there (review.js). aws_helper.js reaches S3 through the
// signed-in user's Cognito token, given the AWS SDK's pieces; connect() hands
// it them, as reading theater does.

import { refreshToken } from 'lib/ldcjs/aws_helper';
import { fromCognitoIdentity } from '@aws-sdk/credential-provider-cognito-identity';
import { CognitoIdentityClient } from '@aws-sdk/client-cognito-identity';
import { TranscribeClient } from '@aws-sdk/client-transcribe';
import { S3Client, GetObjectCommand, HeadObjectCommand, ListObjectsV2Command, PutObjectCommand } from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

// The bucket, from the page (AUDIO_S3_BUCKET; ActItOutController#show): ugain's
// was the literal 'coghealth'.
export const BUCKET = document.querySelector('meta[name="audio-s3-bucket"]')?.content || '';

export function connect() {
    refreshToken({
        fromCognitoIdentity,
        CognitoIdentityClient,
        TranscribeClient,
        S3Client,
        GetObjectCommand,
        HeadObjectCommand,
        ListObjectsV2Command,
        PutObjectCommand,
        Upload,
        getSignedUrl
    });
}
