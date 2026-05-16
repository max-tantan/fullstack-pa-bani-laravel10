<?php

namespace App\Http\Controllers\Api;

use App\Models\Post;
use Illuminate\Http\Request;
use App\Http\Controllers\Controller;
use App\Http\Resources\PostResource;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Facades\Storage;

class PostController extends Controller
{
    /**
     * index
     *
     * @return void
     */
    public function index()
    {
        //get all posts
        $posts = Post::latest()->paginate(5);

        //return collection of posts as a resource
        return new PostResource(true, 'List Data Posts', $posts);
    }

    /**
     * store
     *
     * @param  mixed $request
     * @return void
     */
    public function store(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'title'   => 'required|string|max:255',
            'content' => 'required|string',
            'image'   => 'nullable|image|mimes:jpeg,png,jpg,gif,webp|max:2048',
        ]);

        if ($validator->fails()) {
            return new PostResource(false, 'Validasi gagal', $validator->errors());
        }

        $imageName = null;
        if ($request->hasFile('image')) {
            $image = $request->file('image');
            $imageName = $image->hashName();
            $image->storeAs('public/posts', $imageName);
        }

        $post = Post::create([
            'image'   => $imageName,
            'title'   => $request->title,
            'content' => $request->content,
        ]);

        return new PostResource(true, 'Data Post Berhasil Ditambahkan!', $post);
    }

    /**
     * show
     *
     * @param  mixed $id
     * @return void
     */
    public function show($id)
    {
        //find post by id
        $post = Post::find($id);

        //check if post exists
        if (!$post) {
            return response()->json([
                'status' => false,
                'message' => 'Data Post Tidak Ditemukan!'
            ], 404);
        }

        //return response
        return new PostResource(true, 'Detail Data Post', $post);
    }

    public function update(Request $request, $id)
    {
        $validator = Validator::make($request->all(), [
            'title'   => 'required|string|max:255',
            'content' => 'required|string',
            'image'   => 'nullable|image|mimes:jpeg,png,jpg,gif,webp|max:2048',
        ]);

        if ($validator->fails()) {
            return new PostResource(false, 'Validasi gagal', $validator->errors());
        }

        $post = Post::find($id);

        if (!$post) {
            return response()->json([
                'status'  => false,
                'message' => 'Data Post Tidak Ditemukan!'
            ], 404);
        }

        if ($request->hasFile('image')) {
            $image = $request->file('image');
            $image->storeAs('public/posts', $image->hashName());

            // Delete old image using raw value (not accessor URL)
            $oldImage = $post->getRawOriginal('image');
            if ($oldImage) {
                Storage::delete('public/posts/' . $oldImage);
            }

            $post->update([
                'image'   => $image->hashName(),
                'title'   => $request->title,
                'content' => $request->content,
            ]);
        } else {
            $post->update([
                'title'   => $request->title,
                'content' => $request->content,
            ]);
        }

        return new PostResource(true, 'Data Post Berhasil Diubah!', $post);
    }

    public function destroy($id)
    {
        $post = Post::find($id);

        if (!$post) {
            return response()->json([
                'status'  => false,
                'message' => 'Data Post Tidak Ditemukan!'
            ], 404);
        }

        // Delete image using raw value (not accessor URL)
        $oldImage = $post->getRawOriginal('image');
        if ($oldImage) {
            Storage::delete('public/posts/' . $oldImage);
        }

        $post->delete();

        return new PostResource(true, 'Data Post Berhasil Dihapus!', null);
    }
}
