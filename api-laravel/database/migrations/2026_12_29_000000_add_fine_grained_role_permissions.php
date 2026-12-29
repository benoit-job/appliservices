<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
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
        'figer-les-rapports' => 'Archiver les rapports',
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

    private array $permissionsExistantes = [
        'gerer-les-plateformes', 'gerer-les-utilisateurs', 'gerer-les-roles-et-permissions',
        'gerer-les-types-d-activites', 'gerer-les-activites', 'saisir-des-transactions',
        'valider-des-transactions', 'voir-les-rapports', 'gerer-l-inventaire', 'gerer-les-parametres',
    ];

    public function up(): void
    {
        foreach ($this->permissions as $slug => $nom) {
            DB::table('permissions')->updateOrInsert(
                ['slug' => $slug],
                ['nom' => $nom, 'updated_at' => now(), 'created_at' => now()],
            );
        }

        $permissionIds = DB::table('permissions')->pluck('id', 'slug');
        $parDefaut = [
            'gestionnaire' => [
                'voir-tableau-de-bord', 'voir-graphiques', 'voir-activites', 'gerer-les-activites',
                'voir-transactions', 'saisir-des-transactions', 'gerer-les-transactions', 'valider-des-transactions',
                'voir-echeances', 'gerer-les-echeances', 'voir-inventaire', 'gerer-l-inventaire',
                'voir-rapports', 'figer-les-rapports', 'voir-types-activites', 'gerer-les-types-d-activites',
                'voir-categories-transactions', 'gerer-les-categories-transactions', 'voir-utilisateurs',
                'gerer-les-utilisateurs', 'voir-notifications', 'voir-audit',
            ],
            'gerant' => [
                'voir-tableau-de-bord', 'voir-activites', 'voir-transactions', 'saisir-des-transactions', 'voir-echeances',
            ],
            'auditeur' => [
                'voir-tableau-de-bord', 'voir-graphiques', 'voir-activites', 'voir-transactions',
                'voir-echeances', 'voir-inventaire', 'voir-rapports', 'voir-notifications', 'voir-audit',
            ],
        ];

        foreach (DB::table('roles')->get(['id', 'slug']) as $role) {
            $slugs = in_array($role->slug, ['proprietaire', 'super-admin-plateformes'], true)
                ? array_keys($this->permissions)
                : ($parDefaut[$role->slug] ?? []);

            foreach ($slugs as $slug) {
                if (isset($permissionIds[$slug])) {
                    DB::table('permission_role')->insertOrIgnore([
                        'role_id' => $role->id,
                        'permission_id' => $permissionIds[$slug],
                    ]);
                }
            }
        }
    }

    public function down(): void
    {
        $nouveauxSlugs = array_values(array_diff(array_keys($this->permissions), $this->permissionsExistantes));
        $ids = DB::table('permissions')->whereIn('slug', $nouveauxSlugs)->pluck('id');
        DB::table('permission_role')->whereIn('permission_id', $ids)->delete();
        DB::table('permissions')->whereIn('slug', $nouveauxSlugs)->delete();
    }
};
