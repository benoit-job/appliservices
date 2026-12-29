<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\JournalAudit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

abstract class ApiController extends Controller
{
    protected function ok(array $data = [], string $message = 'OK', int $code = 200): JsonResponse
    {
        return response()->json([
            'statut' => 'ok',
            'message' => $message,
            ...$data,
        ], $code);
    }

    protected function erreur(string $message, int $code = 422, array $erreurs = []): JsonResponse
    {
        return response()->json([
            'statut' => 'erreur',
            'message' => $message,
            'erreurs' => $erreurs,
        ], $code);
    }

    protected function auditer(Request $request, string $action, string $entite, ?int $entiteId = null, array $details = []): void
    {
        JournalAudit::create([
            'utilisateur_id' => $request->user()?->id,
            'action' => $action,
            'entite' => $entite,
            'entite_id' => $entiteId,
            'details' => $details,
            'adresse_ip' => $request->ip(),
            'agent_utilisateur' => substr((string) $request->userAgent(), 0, 255),
        ]);
    }

    protected function historiser(Request $request, string $entite, int $entiteId, string $action, ?array $avant, ?array $apres): void
    {
        DB::table('historique_donnees')->insert([
            'entite' => $entite,
            'entite_id' => $entiteId,
            'action' => $action,
            'utilisateur_id' => $request->user()?->id,
            'donnees_avant' => $avant === null ? null : json_encode($avant, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            'donnees_apres' => $apres === null ? null : json_encode($apres, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            'adresse_ip' => $request->ip(),
            'created_at' => now(),
        ]);
    }

    protected function estCompteEntreprise(Request $request): bool
    {
        return (bool) $request->user()?->est_compte_entreprise;
    }

    protected function plateformeId(Request $request): ?int
    {
        return $request->user()?->plateforme_id;
    }

    /**
     * Store every selected value in a JSON map while retaining the first value
     * in the legacy scalar column used by existing reports and relationships.
     *
     * @param list<string> $fields
     */
    protected function normaliserSelectsMultiples(Request $request, array $fields): void
    {
        $selectValues = (array) $request->input('select_values', []);
        $hasSelectionUpdate = array_key_exists('select_values', $request->all());

        foreach ($fields as $field) {
            if (! array_key_exists($field, $request->all())) {
                continue;
            }

            $hasSelectionUpdate = true;
            $raw = $request->input($field);
            $values = is_array($raw)
                ? $raw
                : (is_string($raw) && str_contains($raw, ',') ? explode(',', $raw) : [$raw]);
            $values = array_values(array_unique(array_filter(array_map(
                static fn ($value) => is_scalar($value) ? trim((string) $value) : '',
                $values,
            ), static fn ($value) => $value !== '')));

            if ($values) {
                $selectValues[$field] = $values;
            } else {
                unset($selectValues[$field]);
            }

            $firstValue = $values[0] ?? null;
            if (in_array($field, ['actif', 'lu', 'a_versement_recurrent'], true) && $firstValue !== null) {
                $firstValue = filter_var($firstValue, FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE) ?? false;
            }

            $request->merge([$field => $firstValue]);
        }

        if ($hasSelectionUpdate) {
            $request->merge(['select_values' => $selectValues ?: null]);
        }
    }
}
