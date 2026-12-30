<?php

namespace App\Http\Controllers\Api\V1;

use App\Models\Plateforme;
use App\Models\Role;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Http\UploadedFile;
use Illuminate\Validation\Rule;

class PlateformeController extends ApiController
{
    public function index(Request $request): JsonResponse
    {
        if (!$this->estCompteEntreprise($request)) {
            return $this->erreur('Accès réservé au compte entreprise.', 403);
        }

        return $this->ok([
            'donnees' => Plateforme::withCount(['utilisateurs', 'activites'])
                ->latest()
                ->get(),
        ]);
    }

    public function show(Request $request, Plateforme $plateforme): JsonResponse
    {
        if (!$this->peutGererPlateforme($request, $plateforme)) {
            return $this->erreur('Vous ne pouvez consulter que votre client.', 403);
        }

        return $this->ok(['donnees' => $plateforme
            ->load(['activites:id,plateforme_id,nom,code,jours_versement,montant_versement,statut'])
            ->loadCount(['utilisateurs', 'activites'])]);
    }

    public function store(Request $request): JsonResponse
    {
        if (!$this->estCompteEntreprise($request)) {
            return $this->erreur('Accès réservé au compte entreprise.', 403);
        }

        $donnees = $this->valider($request);
        $donnees['slug'] = $donnees['slug'] ?: Str::slug($donnees['nom']);
        $image = $request->file('image');
        unset($donnees['image']);
        $donnees['image_url'] = null;

        $plateforme = Plateforme::create($donnees);
        if ($image instanceof UploadedFile) {
            $plateforme->update(['image_url' => $this->stockerLogo($image, $plateforme)]);
        }
        $role = Role::where('slug', 'proprietaire')->first();

        $utilisateur = User::create([
            'plateforme_id' => $plateforme->id,
            'role_id' => $role?->id,
            'est_compte_entreprise' => false,
            'nom' => $request->input('utilisateur_defaut.nom', 'Administrateur '.$plateforme->nom),
            'email' => $request->input('utilisateur_defaut.email'),
            'mot_de_passe' => Hash::make($request->input('utilisateur_defaut.mot_de_passe')),
            'telephone' => $request->input('utilisateur_defaut.telephone'),
            'statut' => 'actif',
        ]);

        $this->auditer($request, 'creer', 'plateformes', $plateforme->id, [
            'plateforme' => $plateforme->nom,
            'utilisateur_defaut' => $utilisateur->email,
        ]);

        return $this->ok([
            'donnees' => $plateforme->loadCount(['utilisateurs', 'activites']),
            'utilisateur_defaut' => $utilisateur->load('role'),
        ], 'Client créé.', 201);
    }

    public function update(Request $request, Plateforme $plateforme): JsonResponse
    {
        if (!$this->peutGererPlateforme($request, $plateforme)) {
            return $this->erreur('Vous ne pouvez modifier que votre client.', 403);
        }

        $donnees = $this->valider($request, $plateforme->id, false);
        if (array_key_exists('slug', $donnees) && empty($donnees['slug'])) {
            $donnees['slug'] = Str::slug($donnees['nom']);
        }

        $donnees['image_url'] = $this->traiterImage($request, $plateforme);
        $plateforme->update($donnees);
        $this->auditer($request, 'modifier', 'plateformes', $plateforme->id, $donnees);

        return $this->ok(['donnees' => $plateforme->refresh()->loadCount(['utilisateurs', 'activites'])], 'Client modifié.');
    }

    public function enregistrerLogo(Request $request, Plateforme $plateforme): JsonResponse
    {
        if (!$this->peutGererPlateforme($request, $plateforme)) {
            return $this->erreur('Vous ne pouvez modifier que votre client.', 403);
        }

        $request->validate(['image' => ['required', 'file', 'mimetypes:image/jpeg,image/png,image/webp,image/heic,image/heif,image/heic-sequence,image/heif-sequence,image/avif', 'max:8192']]);
        $fichier = $request->file('image');
        $ancienneImage = $plateforme->image_url;
        $plateforme->update(['image_url' => $this->stockerLogo($fichier, $plateforme)]);
        $this->supprimerFichierLogo($ancienneImage, $plateforme->id);

        $this->auditer($request, 'modifier_logo', 'plateformes', $plateforme->id);

        return $this->ok(['donnees' => $plateforme->fresh()], 'Logo enregistré.');
    }

    public function supprimerLogo(Request $request, Plateforme $plateforme): JsonResponse
    {
        if (!$this->peutGererPlateforme($request, $plateforme)) {
            return $this->erreur('Vous ne pouvez modifier que votre client.', 403);
        }

        $this->supprimerFichierLogo($plateforme->image_url, $plateforme->id);
        $plateforme->update(['image_url' => null]);
        $this->auditer($request, 'supprimer_logo', 'plateformes', $plateforme->id);

        return $this->ok(['donnees' => $plateforme->fresh()], 'Logo supprimé.');
    }

    public function changerStatut(Request $request, Plateforme $plateforme): JsonResponse
    {
        if (!$this->estCompteEntreprise($request)) {
            return $this->erreur('Accès réservé au compte entreprise.', 403);
        }

        $donnees = $request->validate([
            'statut' => ['required', Rule::in(['actif', 'suspendu', 'desactive'])],
        ]);

        $plateforme->update($donnees);
        $plateforme->utilisateurs()->update([
            'statut' => $donnees['statut'] === 'actif' ? 'actif' : 'suspendu',
        ]);

        if ($donnees['statut'] !== 'actif') {
            $plateforme->utilisateurs()->each(fn (User $user) => $user->tokens()->delete());
        }

        $this->auditer($request, $donnees['statut'], 'plateformes', $plateforme->id);

        return $this->ok(['donnees' => $plateforme->refresh()->loadCount(['utilisateurs', 'activites'])], 'Statut du client mis à jour.');
    }

    private function valider(Request $request, ?int $id = null, bool $avecUtilisateurDefaut = true): array
    {
        $this->normaliserSelectsMultiples($request, ['statut']);
        $regles = [
            'nom' => ['required', 'string', 'max:180'],
            'slug' => ['nullable', 'string', 'max:120', Rule::unique('plateformes', 'slug')->ignore($id)],
            'email_contact' => ['nullable', 'email', 'max:180'],
            'telephone_contact' => ['nullable', 'string', 'max:40'],
            'adresse' => ['nullable', 'string', 'max:255'],
            'statut' => ['required', Rule::in(['actif', 'suspendu', 'desactive'])],
            'limite_utilisateurs' => ['required', 'integer', 'min:1', 'max:10000'],
            'limite_activites' => ['required', 'integer', 'min:1', 'max:100000'],
            'image_url' => ['nullable', 'string', 'max:255'],
            'image' => ['nullable', 'file', 'mimetypes:image/jpeg,image/png,image/webp,image/heic,image/heif,image/heic-sequence,image/heif-sequence,image/avif', 'max:8192'],
            'options' => ['nullable', 'array'],
            'select_values' => ['nullable', 'array'],
        ];

        if ($avecUtilisateurDefaut) {
            $regles += [
                'utilisateur_defaut.nom' => ['required', 'string', 'max:180'],
                'utilisateur_defaut.email' => ['required', 'email', 'max:180', 'unique:utilisateurs,email'],
                'utilisateur_defaut.mot_de_passe' => ['required', 'string', 'min:8'],
                'utilisateur_defaut.telephone' => ['nullable', 'string', 'max:40'],
            ];
        }

        return $request->validate($regles);
    }

    public function afficherLogo(int $plateforme, string $filename)
    {
        abort_unless(preg_match('/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/', $filename), 404);
        $path = base_path('../storage/logos/' . $plateforme . '/' . $filename);
        abort_unless(is_file($path), 404);

        return response()->file($path, [
            'Content-Type' => mime_content_type($path) ?: 'application/octet-stream',
            'Cache-Control' => 'public, max-age=86400',
        ]);
    }

    private function traiterImage(Request $request, Plateforme $plateforme): ?string
    {
        if (!$request->hasFile('image')) return $request->input('image_url', $plateforme->image_url);
        $fichier = $request->file('image');
        if (!$fichier || !$fichier->isValid()) return $plateforme->image_url;

        $ancienneImage = $plateforme->image_url;
        $nouvelleImage = $this->stockerLogo($fichier, $plateforme);
        $this->supprimerFichierLogo($ancienneImage, $plateforme->id);
        return $nouvelleImage;
    }

    private function stockerLogo(UploadedFile $fichier, Plateforme $plateforme): string
    {
        $repertoire = base_path('../storage/logos/' . $plateforme->id);
        if (!is_dir($repertoire) && !mkdir($repertoire, 0775, true) && !is_dir($repertoire)) {
            throw new \RuntimeException('Impossible de créer le dossier du logo du client.');
        }

        $extension = strtolower($fichier->getClientOriginalExtension());
        if (!in_array($extension, ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif', 'avif'], true)) {
            $extension = match ($fichier->getMimeType()) {
                'image/png' => 'png',
                'image/webp' => 'webp',
                'image/heic', 'image/heic-sequence' => 'heic',
                'image/heif', 'image/heif-sequence' => 'heif',
                'image/avif' => 'avif',
                default => 'jpg',
            };
        }

        $filename = Str::uuid() . '.' . $extension;
        $fichier->move($repertoire, $filename);
        return '/api/v1/storage/logos/' . $plateforme->id . '/' . $filename;
    }

    private function peutGererPlateforme(Request $request, Plateforme $plateforme): bool
    {
        return $this->estCompteEntreprise($request)
            || (int) $this->plateformeId($request) === (int) $plateforme->id;
    }

    private function supprimerFichierLogo(?string $url, ?int $plateformeId = null): void
    {
        if (!$url || !str_starts_with($url, '/storage/')) return;
        if (preg_match('#^(?:/api/v1)?/storage/logos/(\d+)/([a-zA-Z0-9][a-zA-Z0-9._-]*)$#', $url, $matches)) {
            if ($plateformeId !== null && (int) $matches[1] !== $plateformeId) return;
            $path = base_path('../storage/logos/' . $matches[1] . '/' . $matches[2]);
            if (is_file($path)) unlink($path);
            return;
        }
        Storage::disk('public')->delete(substr($url, strlen('/storage/')));
    }
}
