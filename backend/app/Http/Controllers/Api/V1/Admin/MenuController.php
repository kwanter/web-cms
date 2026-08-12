<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Admin\MenuResource;
use App\Models\Menu;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

class MenuController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        $menus = Menu::query()
            ->when(
                $request->has('menu_location'),
                fn ($query) => $query->where('menu_location', $request->string('menu_location')->value())
            )
            ->orderBy('sort_order')
            ->get();

        $roots = $menus->whereNull('parent_id')->values();

        $tree = $roots->map(function (Menu $menu) use ($menus) {
            return $this->buildTreeNode($menu, $menus);
        });

        return MenuResource::collection($tree);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'label' => ['required', 'string', 'max:255'],
            'menu_location' => ['required', 'string', 'in:header,footer'],
            'url' => ['nullable', 'string', 'max:2048', 'starts_with:http://,https://,/'],
            'target' => ['nullable', 'string', 'in:_self,_blank'],
            'link_type' => ['nullable', 'string', 'in:post,page,route,external'],
            'route_name' => ['nullable', 'string', 'max:255'],
            'linked_post_id' => ['nullable', 'integer', 'exists:posts,id'],
            'parent_id' => ['nullable', 'integer', 'exists:menus,id'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $sortOrder = $validated['sort_order'] ?? null;
        if ($sortOrder === null) {
            $maxSort = Menu::query()
                ->where('menu_location', $validated['menu_location'])
                ->when(
                    isset($validated['parent_id']),
                    fn ($query) => $query->where('parent_id', $validated['parent_id'])
                )
                ->when(
                    ! isset($validated['parent_id']),
                    fn ($query) => $query->whereNull('parent_id')
                )
                ->max('sort_order');

            $sortOrder = ($maxSort ?? -1) + 1;
        }

        $menu = Menu::query()->create([
            'parent_id' => $validated['parent_id'] ?? null,
            'label' => $validated['label'],
            'url' => $validated['url'] ?? null,
            'target' => $validated['target'] ?? '_self',
            'menu_location' => $validated['menu_location'],
            'link_type' => $validated['link_type'] ?? 'route',
            'route_name' => $validated['route_name'] ?? null,
            'linked_post_id' => $validated['linked_post_id'] ?? null,
            'sort_order' => $sortOrder,
            'is_active' => $validated['is_active'] ?? true,
        ]);

        return response()->json(
            MenuResource::make($menu->load('children')),
            Response::HTTP_CREATED
        );
    }

    public function show(Menu $menu): MenuResource
    {
        return MenuResource::make($menu->load('children'));
    }

    public function update(Request $request, Menu $menu): JsonResponse
    {
        $validated = $request->validate([
            'label' => ['sometimes', 'required', 'string', 'max:255'],
            'menu_location' => ['sometimes', 'required', 'string', 'in:header,footer'],
            'url' => ['nullable', 'string', 'max:2048', 'starts_with:http://,https://,/'],
            'target' => ['nullable', 'string', 'in:_self,_blank'],
            'link_type' => ['nullable', 'string', 'in:post,page,route,external'],
            'route_name' => ['nullable', 'string', 'max:255'],
            'linked_post_id' => ['nullable', 'integer', 'exists:posts,id'],
            'parent_id' => ['nullable', 'integer', 'exists:menus,id'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        // Reject self-parenting and cycles (same guard as reorder).
        if (array_key_exists('parent_id', $validated)) {
            $newParent = $validated['parent_id'];

            if ($newParent === $menu->id) {
                return response()->json([
                    'message' => 'Menu tidak boleh menjadi induk dari dirinya sendiri.',
                    'errors' => ['parent_id' => ['Menu tidak boleh menjadi induk dari dirinya sendiri.']],
                ], 422);
            }

            // Build parent map with the proposed change applied.
            $parentMap = [];
            Menu::query()->each(function (Menu $m) use (&$parentMap, $menu, $newParent) {
                $parentMap[$m->id] = $m->id === $menu->id ? $newParent : $m->parent_id;
            });

            $visited = [];
            $current = $menu->id;
            while ($current !== null) {
                if (isset($visited[$current])) {
                    return response()->json([
                        'message' => 'Deteksi siklus pada menu — parent_id membentuk lingkaran.',
                        'errors' => ['parent_id' => ['Parent menu membentuk siklus.']],
                    ], 422);
                }
                $visited[$current] = true;
                $current = $parentMap[$current] ?? null;
            }
        }

        $menu->update([
            'label' => $validated['label'] ?? $menu->label,
            'menu_location' => $validated['menu_location'] ?? $menu->menu_location,
            'url' => $validated['url'] ?? $menu->url,
            'target' => $validated['target'] ?? $menu->target,
            'link_type' => $validated['link_type'] ?? $menu->link_type,
            'route_name' => $validated['route_name'] ?? $menu->route_name,
            'linked_post_id' => $validated['linked_post_id'] ?? $menu->linked_post_id,
            'parent_id' => $validated['parent_id'] ?? $menu->parent_id,
            'sort_order' => $validated['sort_order'] ?? $menu->sort_order,
            'is_active' => $validated['is_active'] ?? $menu->is_active,
        ]);

        return response()->json(MenuResource::make($menu->load('children')));
    }

    public function destroy(Menu $menu): JsonResponse
    {
        $this->deleteMenuRecursive($menu);

        return response()->json(null, Response::HTTP_NO_CONTENT);
    }

    public function reorder(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'items' => ['required', 'array'],
            'items.*.id' => ['required', 'integer', 'exists:menus,id'],
            'items.*.sort_order' => ['required', 'integer', 'min:0'],
            'items.*.parent_id' => ['nullable', 'integer', 'exists:menus,id'],
        ]);

        // Reject self-parenting: a menu cannot be its own parent, otherwise
        // the node becomes unreachable from the root tree (AUD-06).
        foreach ($validated['items'] as $item) {
            if (($item['parent_id'] ?? null) === $item['id']) {
                return response()->json([
                    'message' => 'Menu tidak boleh menjadi induk dari dirinya sendiri.',
                    'errors' => ['items.*.parent_id' => ['Menu tidak boleh menjadi induk dari dirinya sendiri.']],
                ], 422);
            }
        }

        // Reject cycles: build the post-update parent map and verify no menu
        // can reach itself by following parent pointers.
        $parentMap = [];
        $batchIds = [];
        foreach ($validated['items'] as $item) {
            $id = $item['id'];
            $batchIds[$id] = true;
            $parentMap[$id] = $item['parent_id']
                ?? Menu::query()->where('id', $id)->value('parent_id');
        }
        // For menus not in the batch, seed from current DB state.
        Menu::query()->whereNotIn('id', array_keys($batchIds))->each(function (Menu $m) use (&$parentMap) {
            $parentMap[$m->id] = $m->parent_id;
        });

        foreach (array_keys($parentMap) as $startId) {
            $visited = [];
            $current = $startId;
            while ($current !== null) {
                if (isset($visited[$current])) {
                    return response()->json([
                        'message' => 'Deteksi siklus pada menu — parent_id membentuk lingkaran.',
                        'errors' => ['items.*.parent_id' => ['Parent menu membentuk siklus.']],
                    ], 422);
                }
                $visited[$current] = true;
                $current = $parentMap[$current] ?? null;
            }
        }

        DB::transaction(function () use ($validated) {
            foreach ($validated['items'] as $item) {
                $attributes = ['sort_order' => $item['sort_order']];
                if (array_key_exists('parent_id', $item)) {
                    $attributes['parent_id'] = $item['parent_id'];
                }
                Menu::query()
                    ->where('id', $item['id'])
                    ->update($attributes);
            }
        });

        return response()->json(['message' => 'Menu order updated successfully']);
    }

    /**
     * @param  Collection<int, Menu>  $allMenus
     * @param  array<int, bool>  $visited
     */
    private function buildTreeNode(Menu $menu, Collection $allMenus, array $visited = []): Menu
    {
        if (isset($visited[$menu->id])) {
            return $menu;
        }
        $visited[$menu->id] = true;

        $children = $allMenus->where('parent_id', $menu->id)->sortBy('sort_order')->values();

        foreach ($children as $child) {
            $this->buildTreeNode($child, $allMenus, $visited);
        }

        $menu->setRelation('children', $children);

        return $menu;
    }

    /** @param  array<int, bool>  $visited */
    private function deleteMenuRecursive(Menu $menu, array $visited = []): void
    {
        if (isset($visited[$menu->id])) {
            return;
        }
        $visited[$menu->id] = true;

        foreach ($menu->children as $child) {
            $this->deleteMenuRecursive($child, $visited);
        }

        $menu->delete();
    }
}
