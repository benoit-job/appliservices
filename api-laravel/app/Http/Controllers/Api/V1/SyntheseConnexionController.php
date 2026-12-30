<?php

namespace App\Http\Controllers\Api\V1;

use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class SyntheseConnexionController extends ApiController
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $plateformeId = $user->plateforme_id;
        $token = $user->currentAccessToken();
        $connectedSinceMinutes = $token?->created_at
            ? (int) floor(abs(now()->diffInSeconds($token->created_at)) / 60)
            : 0;

        $users = User::query()->where('plateforme_id', $plateformeId);
        $usersTotal = (clone $users)->count();
        $activitiesTotal = DB::table('activites')
            ->where('plateforme_id', $plateformeId)
            ->whereNull('deleted_at')
            ->count();
        $weeklyExpenses = DB::table('transactions as transactions')
            ->join('activites as activities', 'activities.id', '=', 'transactions.activite_id')
            ->where('activities.plateforme_id', $plateformeId)
            ->whereNull('activities.deleted_at')
            ->whereNull('transactions.deleted_at')
            ->where('transactions.type', 'decaissement')
            ->whereDate('transactions.date_transaction', '>=', now()->startOfWeek()->toDateString())
            ->whereDate('transactions.date_transaction', '<=', now()->toDateString())
            ->sum('transactions.montant');

        $connectedUsers = DB::table('personal_access_tokens as tokens')
            ->join('utilisateurs as users', function ($join) {
                $join->on('users.id', '=', 'tokens.tokenable_id')
                    ->where('tokens.tokenable_type', User::class);
            })
            ->where('users.plateforme_id', $plateformeId)
            ->where('users.statut', 'actif')
            ->whereNull('users.deleted_at')
            ->where('tokens.last_used_at', '>=', now()->subMinutes(5))
            ->distinct('users.id')
            ->count('users.id');

        return $this->ok([
            'donnees' => [
                'minutes_since_connection' => $connectedSinceMinutes,
                'weekly_expenses' => (float) $weeklyExpenses,
                'activities_total' => $activitiesTotal,
                'connected_users' => $connectedUsers,
                'users_total' => $usersTotal,
            ],
        ]);
    }
}
