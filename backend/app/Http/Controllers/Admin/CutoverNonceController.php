<?php

declare(strict_types=1);

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Services\Updater\V2\ControlPlaneException;
use App\Services\Updater\V2\FrontendOperationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/**
 * Dedicated POST routes for cutover nonce authority.
 *
 * These routes are the ONLY authority surface for nonce issuance and submission.
 * Route-specific CSRF provenance is handled by CutoverNonceProvenance middleware
 * which runs AFTER VerifyCsrfToken and creates a signed unforgeable marker.
 * The domain layer validates the signature — no manual attribute setting here.
 *
 * The controller only validates input shape and delegates to the facade.
 * Auth/role/session/CSRF/provenance are all enforced by middleware + domain.
 */
final class CutoverNonceController extends Controller
{
    /**
     * POST /admin/cutover/issue
     *
     * Issue or reissue a nonce. Returns the plaintext exactly once in this
     * response with strict no-store cache headers. The plaintext is never
     * persisted in session, flash, logs, or any server state.
     */
    public function issue(Request $request): Response
    {
        $updateId = (int) $request->input('update_id');
        $action = (string) $request->input('action');

        if ($updateId <= 0 || $action === '') {
            return $this->noStoreResponse(['error' => 'update_id and action are required.'], 422);
        }

        try {
            $result = FrontendOperationService::fromConfig()->issueNonce($updateId, $action);

            return $this->noStoreResponse([
                'plaintext' => $result['plaintext'],
                'phrase_prefix' => $result['phrase_prefix'],
                'attestation_id' => $result['attestation_id'],
                'operation_id' => $result['operation_id'],
                'generation' => $result['generation'],
                'expires_at' => $result['expires_at'],
                'action' => $result['action'],
            ]);
        } catch (ControlPlaneException $e) {
            return $this->noStoreResponse(['error' => $e->getMessage()], 422);
        }
    }

    /**
     * POST /admin/cutover/activate
     *
     * Submit the activation confirmation phrase. The phrase is read from the
     * request body — it is never stored in session/flash/component state.
     */
    public function activate(Request $request): JsonResponse
    {
        $updateId = (int) $request->input('update_id');
        $phrase = (string) $request->input('phrase');

        if ($updateId <= 0 || trim($phrase) === '') {
            return response()->json(['error' => 'update_id and phrase are required.'], 422);
        }

        try {
            $result = FrontendOperationService::fromConfig()->activateWithNonce($updateId, $phrase);

            return response()->json($result);
        } catch (ControlPlaneException $e) {
            return response()->json(['error' => $e->getMessage()], 422);
        }
    }

    public function cutover(Request $request): JsonResponse
    {
        $updateId = (int) $request->input('update_id');
        $phrase = (string) $request->input('phrase');

        if ($updateId <= 0 || trim($phrase) === '') {
            return response()->json(['error' => 'update_id and phrase are required.'], 422);
        }

        try {
            return response()->json(
                FrontendOperationService::fromConfig()->cutoverWithNonce($updateId, $phrase),
            );
        } catch (ControlPlaneException $e) {
            return response()->json(['error' => $e->getMessage()], 422);
        }
    }

    /**
     * POST /admin/cutover/rollback
     *
     * Submit the rollback confirmation phrase.
     */
    public function rollback(Request $request): JsonResponse
    {
        $updateId = (int) $request->input('update_id');
        $phrase = (string) $request->input('phrase');

        if ($updateId <= 0 || trim($phrase) === '') {
            return response()->json(['error' => 'update_id and phrase are required.'], 422);
        }

        try {
            $result = FrontendOperationService::fromConfig()->rollbackWithNonce($updateId, $phrase);

            return response()->json($result);
        } catch (ControlPlaneException $e) {
            return response()->json(['error' => $e->getMessage()], 422);
        }
    }

    /**
     * POST /admin/cutover/resume
     *
     * Resume a previously claimed operation. Phrase is MANDATORY — resume
     * always validates the exact phrase against the consumed claim.
     */
    public function resume(Request $request): JsonResponse
    {
        $updateId = (int) $request->input('update_id');
        $phrase = (string) $request->input('phrase');

        if ($updateId <= 0 || trim($phrase) === '') {
            return response()->json(['error' => 'update_id and phrase are required for resume.'], 422);
        }

        try {
            $result = FrontendOperationService::fromConfig()->resumeWithClaim($updateId, $phrase);

            return response()->json($result);
        } catch (ControlPlaneException $e) {
            return response()->json(['error' => $e->getMessage()], 422);
        }
    }

    /**
     * Return a no-store JSON response. Used for issue to ensure plaintext
     * is never cached by any intermediary.
     */
    /**
     * @param  array<string, mixed>  $data
     */
    private function noStoreResponse(array $data, int $status = 200): Response
    {
        return new Response(
            json_encode($data, JSON_THROW_ON_ERROR),
            $status,
            [
                'Content-Type' => 'application/json',
                'Cache-Control' => 'private, no-store, max-age=0, must-revalidate',
                'CDN-Cache-Control' => 'no-store',
                'Surrogate-Control' => 'no-store',
                'Pragma' => 'no-cache',
            ],
        );
    }
}
