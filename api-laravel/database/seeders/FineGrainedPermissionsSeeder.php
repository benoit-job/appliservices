<?php

namespace Database\Seeders;

use App\Models\Permission;
use App\Models\Role;
use Illuminate\Database\Seeder;

class FineGrainedPermissionsSeeder extends Seeder
{
    private array $permissions = [
        'voir-tableau-de-bord' => 'Voir le tableau de bord',
        'voir-graphiques' => 'Voir les graphiques',
        'voir-activites' => 'Voir les activités',
        'gerer-les-activites' => 'Gérer les activités',
        'voir-transactions' => 'Voir les transactions',
        'saisir-des-transactions' => 'Saisir des transactions',
        'gerer-les-transactions' => 'Gérer les transactions',
        'valider-des-transactions' => 'Valider des transactions',
        'voir-echeances' => 'Voir les échéances',
        'gerer-les-echeances' => 'Gérer les échéances',
        'voir-inventaire' => 'Voir l’inventaire',
        'gerer-l-inventaire' => 'Gérer l’inventaire',
        'voir-rapports' => 'Voir les rapports',
        'figer-les-rapports' => 'Figer les rapports',
        'voir-types-activites' => 'Voir les types d’activités',
        'gerer-les-types-d-activites' => 'Gérer les types d’activités',
        'voir-categories-transactions' => 'Voir les catégories financières',
        'gerer-les-categories-transactions' => 'Gérer les catégories financières',
        'voir-utilisateurs' => 'Voir les utilisateurs',
        'gerer-les-utilisateurs' => 'Gérer les utilisateurs',
        'voir-plateformes' => 'Voir les plateformes',
        'gerer-les-plateformes' => 'Gérer les plateformes',
        'gerer-les-roles-et-permissions' => 'Gérer les rôles et permissions',
        'voir-notifications' => 'Voir les notifications',
        'voir-audit' => 'Voir le journal d’audit',
        'voir-parametres' => 'Voir les paramètres',
        'gerer-les-parametres' => 'Gérer les paramètres',
    ];

    public function run(): void
    {
        foreach ($this->permissions as $slug => $nom) {
            Permission::updateOrCreate(['slug' => $slug], ['nom' => $nom]);
        }

        $ids = Permission::whereIn('slug', array_keys($this->permissions))->pluck('id', 'slug');
        $defaults = [
            'gestionnaire' => [
                'voir-tableau-de-bord', 'voir-graphiques', 'voir-activites', 'gerer-les-activites',
                'voir-transactions', 'saisir-des-transactions', 'gerer-les-transactions', 'valider-des-transactions',
                'voir-echeances', 'gerer-les-echeances', 'voir-inventaire', 'gerer-l-inventaire',
                'voir-rapports', 'figer-les-rapports', 'voir-types-activites', 'gerer-les-types-d-activites',
                'voir-categories-transactions', 'gerer-les-categories-transactions', 'voir-utilisateurs',
                'gerer-les-utilisateurs', 'voir-notifications', 'voir-audit',
            ],
            'gerant' => ['voir-tableau-de-bord', 'voir-activites', 'voir-transactions', 'saisir-des-transactions', 'voir-echeances'],
            'auditeur' => [
                'voir-tableau-de-bord', 'voir-graphiques', 'voir-activites', 'voir-transactions',
                'voir-echeances', 'voir-inventaire', 'voir-rapports', 'voir-notifications', 'voir-audit',
            ],
        ];

        foreach ($defaults as $roleSlug => $permissionSlugs) {
            $role = Role::where('slug', $roleSlug)->first();
            if ($role) {
                $role->permissions()->syncWithoutDetaching(collect($permissionSlugs)->map(fn ($slug) => $ids[$slug])->all());
            }
        }

        $allPermissionIds = Permission::pluck('id');
        Role::whereIn('slug', ['proprietaire', 'super-admin-plateformes'])->get()
            ->each(fn (Role $role) => $role->permissions()->syncWithoutDetaching($allPermissionIds));
    }
}
