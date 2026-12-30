<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsurePermission
{
    public function handle(Request $request, Closure $next, string $permissions): Response
    {
        $user = $request->user();
        if (! $user) {
            return response()->json(['statut' => 'erreur', 'message' => 'Authentification requise.'], 401);
        }

        $permissionSlugs = explode('|', $permissions);
        $anyPermission = count($permissionSlugs) > 1 || ($permissionSlugs[0] ?? '') === 'any';
        if (($permissionSlugs[0] ?? '') === 'any') {
            array_shift($permissionSlugs);
        }

        $role = $user->role()->with('permissions:id,slug')->first();
        $granted = $role?->permissions->pluck('slug')->all() ?? [];
        $isSystemAdministrator = in_array($role?->slug, ['proprietaire', 'super-admin-plateformes'], true);
        $allowed = $isSystemAdministrator || ($anyPermission
            ? count(array_intersect($permissionSlugs, $granted)) > 0
            : count($permissionSlugs) === 1 && in_array($permissionSlugs[0], $granted, true));

        if (! $allowed) {
            return response()->json(['statut' => 'erreur', 'message' => 'Vous n’avez pas la permission d’effectuer cette action.'], 403);
        }

        return $next($request);
    }
}
