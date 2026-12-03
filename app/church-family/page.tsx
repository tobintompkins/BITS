import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";

import { ChurchFamilyFolderForm } from "@/components/home/church-family-folder-form";
import { ChurchFamilyGallery } from "@/components/home/church-family-gallery";
import { HomepageSlideshowManager } from "@/components/home/homepage-slideshow-manager";
import { PublicSiteHeader } from "@/components/home/public-site-header";
import { optionalHomepagePhotoAdmin } from "@/server/services/homepage-photo.service";
import { publicChurchFamilyAlbums, publicHomepageSlideshow } from "@/server/services/homepage-slideshow.service";

export const metadata: Metadata = {
  title: "Church Family | First UPC of Saco",
  description: "See life at First UPC of Saco.",
};

function photoCountLabel(count: number) {
  return count === 1 ? "1 photo" : `${count} photos`;
}

export default async function ChurchFamilyPage({
  searchParams,
}: {
  searchParams: Promise<{ album?: string | string[] }>;
}) {
  await connection();
  const query = await searchParams;
  const requested = Array.isArray(query.album) ? query.album[0] : query.album;
  const [photos, albums, photoAdmin] = await Promise.all([
    publicHomepageSlideshow(),
    publicChurchFamilyAlbums(),
    optionalHomepagePhotoAdmin(),
  ]);
  const selected = albums.find((album) => album.slug === requested) ?? null;
  const albumPhotos = selected
    ? photos.filter((photo) => photo.albumId === selected.id).map((photo) => ({
      src: `/api/homepage-slideshow/${photo.id}`,
      alt: photo.alt,
    }))
    : [];

  return (
    <main className="min-h-screen bg-[var(--bits-page)]">
      <PublicSiteHeader current="church-family" />
      <section className="bg-[var(--bits-navy-deep)] px-4 py-10 text-white sm:px-6">
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Our Church Family</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-white/75 sm:text-base">
              See life at First UPC of Saco.
            </p>
          </div>
          {photoAdmin ? <ChurchFamilyFolderForm /> : null}
        </div>
      </section>
      <section className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8" aria-label="Church family albums">
        {selected ? (
          <div>
            <Link
              href="/church-family"
              className="inline-flex min-h-11 items-center text-sm font-semibold text-[var(--bits-navy)] underline decoration-[var(--bits-gold)] underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--bits-gold)]"
            >
              All albums
            </Link>
            <h2 className="mt-4 text-2xl font-semibold text-[var(--bits-navy)]">{selected.name}</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--bits-muted)]">{selected.description}</p>
            {albumPhotos.length > 0 ? (
              <div className="mt-6">
                <ChurchFamilyGallery key={selected.id} photos={albumPhotos} />
              </div>
            ) : (
              <p className="mt-6 rounded-2xl border border-[var(--bits-border)] bg-white px-5 py-8 text-sm leading-6 text-[var(--bits-navy)] shadow-sm">
                Photos in this album will appear here.
              </p>
            )}
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {albums.map((album) => {
              const coverId = album.coverPhotoId ?? photos.find((photo) => photo.albumId === album.id)?.id ?? null;
              return (
                <li key={album.slug}>
                  <Link
                    href={`/church-family?album=${album.slug}`}
                    className="block overflow-hidden rounded-2xl border border-[var(--bits-border)] bg-white shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--bits-gold)]"
                  >
                    <span className="relative block aspect-[16/9] bg-[var(--bits-navy)]">
                      {coverId ? (
                        <Image
                          src={`/api/homepage-slideshow/${coverId}`}
                          alt=""
                          fill
                          unoptimized
                          sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                          className="object-cover"
                        />
                      ) : (
                        <span className="grid h-full place-items-center px-4 text-center text-sm text-white/75">No photos yet</span>
                      )}
                    </span>
                    <span className="block px-4 py-4">
                      <span className="block text-lg font-semibold text-[var(--bits-navy)]">{album.name}</span>
                      <span className="mt-1 block text-sm leading-6 text-[var(--bits-muted)]">{album.description}</span>
                      <span className="mt-3 block text-xs font-semibold uppercase tracking-[0.14em] text-[var(--bits-gold-hover)]">
                        {photoCountLabel(album.photoCount)}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        {photoAdmin ? (
          <div className="mt-8">
            <HomepageSlideshowManager photos={photos} albums={albums} />
          </div>
        ) : null}
      </section>
    </main>
  );
}
