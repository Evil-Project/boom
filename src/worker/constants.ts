export const novelContentMaxLength = 500_000;
export const maxNovelImportBytes = 2_000_000;
export const d1IsoNowSql = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')";

const novelSelectFor = (bodyExpression: string, tocExpression: string) => `
  SELECT
    novels.id,
    novels.creator_id,
    novels.title,
    novels.description,
    novels.excerpt,
    ${bodyExpression} AS body,
    novels.cover_image_url,
    novels.cover_color,
    novels.tags_json,
    novels.word_count,
    novels.read_minutes,
    novels.like_count,
    novels.bookmark_count,
    novels.view_count,
    novels.series_id,
    novels.chapter_number,
    novels.content_format,
    ${tocExpression} AS toc_json,
    novels.created_at,
    novels.updated_at,
    novels.mature,
    novels.mature_rating,
    novels.visibility,
    novels.is_draft,
    novels.deleted_at,
    creators.handle AS creator_handle,
    creators.display_name AS creator_display_name,
    creators.avatar_url AS creator_avatar_url,
    creators.bio AS creator_bio,
    creators.follower_count AS creator_follower_count,
    creators.following AS creator_following,
    creator_user.profile_visibility AS creator_profile_visibility
  FROM novels
  JOIN creators ON creators.id = novels.creator_id
  JOIN users AS creator_user ON creator_user.id = novels.creator_id
`;

export const novelSelect = novelSelectFor("novels.body", "novels.toc_json");

// List-like surfaces keep the stable Novel shape without reading large content columns.
export const novelSummarySelect = novelSelectFor("''", "'[]'");
