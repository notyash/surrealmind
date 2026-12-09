DEFINE TABLE OVERWRITE memoryDraft SCHEMAFULL
    PERMISSIONS
        FOR select, create, update WHERE workspace IN $auth->memberOf.out
        FOR delete WHERE author = $auth OR workspace.owner = $auth;

    DEFINE FIELD OVERWRITE workspace ON memoryDraft TYPE record<workspace> ASSERT record::exists($value);
    DEFINE FIELD OVERWRITE scope ON memoryDraft TYPE record<scope> ASSERT record::exists($value);
    DEFINE FIELD OVERWRITE author ON memoryDraft TYPE record<user | agent> ASSERT record::exists($value);
    DEFINE FIELD OVERWRITE rawText ON memoryDraft TYPE string ASSERT string::len(string::trim($value)) > 0;
    DEFINE FIELD OVERWRITE labels ON memoryDraft TYPE option<array<string>>;

    DEFINE FIELD OVERWRITE status ON memoryDraft TYPE "draft" | "promoted" | "retired" DEFAULT "draft";
    DEFINE FIELD OVERWRITE promotedRequest ON memoryDraft TYPE option<record<promotionRequest>>;

    DEFINE FIELD OVERWRITE createdAt ON memoryDraft TYPE datetime DEFAULT time::now() READONLY;
    DEFINE FIELD OVERWRITE updatedAt ON memoryDraft TYPE datetime VALUE time::now();

DEFINE INDEX OVERWRITE memory_draft_scope_recency_idx
    ON memoryDraft FIELDS workspace, scope, status, createdAt;
