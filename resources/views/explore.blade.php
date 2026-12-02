@extends('layouts.app')

@section('content')
@php
    $activeQuery = $filters['q'] ?? '';
    $activeFacility = $filters['memilikiFasilitas'] ?? '';
    $hasActiveFilters = $activeQuery !== ''
        || ($filters['jenis'] ?? '') !== ''
        || ($filters['kabupaten'] ?? '') !== ''
        || ($filters['dapatMelakukan'] ?? '') !== ''
        || $activeFacility !== ''
        || (($filters['sort'] ?? '') !== '' && ($filters['sort'] ?? '') !== 'name');
@endphp

<div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 w-full overflow-x-hidden">

    <!-- Header -->
    <div class="mb-8">
        <div class="text-xs text-gray-500 font-medium mb-4 flex items-center gap-2">
            <a href="{{ route('home') }}" class="hover:text-brand-primary">Beranda</a> <span aria-hidden="true">›</span>
            <span class="text-brand-primary font-bold">Direktori Destinasi</span>
        </div>

        <div class="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
            <div>
                <h1 class="text-4xl md:text-5xl leading-tight font-serif font-bold text-gray-900 mb-4" data-reveal-words>Jelajahi Destinasi Sumatera Utara</h1>
                <p class="text-gray-600 text-lg max-w-2xl" data-reveal-up>
                    Temukan {{ \App\Support\IndonesianFormat::number($facets['total']) }} destinasi pilihan di Sumatera Utara, dari pesona alam dan situs bersejarah hingga pengalaman budaya.
                </p>
            </div>
            <div class="flex gap-3" data-reveal-up>
                <a href="{{ route('map') }}" class="bg-white border border-gray-200 text-gray-800 text-xs font-bold px-4 py-2 rounded-full shadow-sm hover:bg-gray-50 flex items-center gap-2">
                    Buka Peta
                </a>
            </div>
        </div>
    </div>

    @php
        $activeType = $filters['jenis'] ?? '';
        $activeKabupaten = $filters['kabupaten'] ?? '';
        $activeSort = $filters['sort'] ?? '';
        $activeActivity = $filters['dapatMelakukan'] ?? '';

        $urlFor = function (array $overrides = []) use ($filters): string {
            $params = array_merge($filters, $overrides);

            return route('destinations', array_filter(
                $params,
                static fn ($value): bool => $value !== null && $value !== ''
            ));
        };
    @endphp

    <section class="mb-8 space-y-3" aria-label="Filter destinasi">
        {{-- Tab kategori --}}
        <div class="flex items-center justify-start gap-2 overflow-x-auto border-b border-slate-200 pb-2 md:justify-center"
             data-category-pills>
            <a href="{{ $urlFor(['jenis' => null, 'page' => null]) }}"
               data-jenis=""
               class="shrink-0 rounded-full px-4 py-1.5 text-xs font-bold whitespace-nowrap transition
                   {{ $activeType === '' ? 'bg-brand-dark text-white' : 'bg-white border border-gray-200 text-gray-700 hover:border-gray-300' }}">
                Semua Kategori
            </a>

            @foreach ($types as $type)
                <a href="{{ $urlFor(['jenis' => $type, 'page' => null]) }}"
                   data-jenis="{{ $type }}"
                   class="shrink-0 rounded-full px-4 py-1.5 text-xs font-bold whitespace-nowrap transition
                       {{ $activeType === $type ? 'bg-brand-dark text-white' : 'bg-white border border-gray-200 text-gray-700 hover:border-gray-300' }}">
                    {{ $type }}
                </a>
            @endforeach

            <a id="destination-reset" href="{{ route('destinations') }}" class="shrink-0 inline-flex whitespace-nowrap rounded-full border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-brand-accent hover:border-brand-accent {{ $hasActiveFilters ? '' : 'hidden' }}">Hapus filter</a>
        </div>

        {{-- Filter urutan, kabupaten/kota, dan aktivitas --}}
        <div class="flex flex-wrap items-center justify-center gap-3 border-b border-slate-200 pb-3">
            <div class="relative w-full sm:w-44">
                <select name="sort" form="destination-search-form" aria-label="Urutan destinasi"
                        class="w-full appearance-none rounded-xl border border-gray-200 bg-white px-4 py-2.5 pr-10 text-sm font-medium text-gray-700 shadow-sm transition hover:border-gray-300 focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/20">
                    <option value="" hidden @selected($activeSort === '')>Urutan</option>
                    @foreach ($sorts as $value => $label)
                        <option value="{{ $value }}" @selected($activeSort === $value)>
                            {{ $label }}
                        </option>
                    @endforeach
                </select>
                <svg class="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="m6 9 6 6 6-6"/>
                </svg>
            </div>

            <div class="relative w-full sm:w-72">
                <select name="kabupaten" form="destination-search-form"
                        aria-label="Saring berdasarkan kabupaten atau kota"
                        class="w-full appearance-none rounded-xl border border-gray-200 bg-white px-4 py-2.5 pr-10 text-sm font-medium text-gray-700 shadow-sm transition hover:border-gray-300 focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/20">
                    <option value="">Semua Kabupaten/Kota</option>
                    @foreach (array_keys($facets['kabupaten']) as $kabupaten)
                        <option value="{{ $kabupaten }}" @selected($activeKabupaten === $kabupaten)>
                            {{ $kabupaten }}
                        </option>
                    @endforeach
                </select>
                <svg class="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="m6 9 6 6 6-6"/>
                </svg>
            </div>

            <div class="relative w-full sm:w-56">
                <select name="dapatMelakukan" form="destination-search-form"
                        aria-label="Saring berdasarkan aktivitas"
                        class="w-full appearance-none rounded-xl border border-gray-200 bg-white px-4 py-2.5 pr-10 text-sm font-medium text-gray-700 shadow-sm transition hover:border-gray-300 focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/20">
                    <option value="">Semua Aktivitas</option>
                    @foreach ($filterOptions['activities'] as $activity)
                        <option value="{{ $activity }}" @selected($activeActivity === $activity)>
                            {{ $activity }}
                        </option>
                    @endforeach
                </select>
                <svg class="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="m6 9 6 6 6-6"/>
                </svg>
            </div>
        </div>
    </section>

    <p id="destination-live-status" class="sr-only" role="status" aria-live="polite"></p>

    <!-- Destination Grid -->
    <div id="destination-results" aria-busy="false">
        @include('partials.destination-results', ['destinations' => $destinations, 'searchPlan' => $searchPlan, 'routeName' => 'destinations'])
    </div>

    <!-- Banner CTA -->
    <div class="bg-brand-dark text-white rounded-3xl p-8 md:p-12 relative overflow-hidden flex flex-col md:flex-row justify-between items-center gap-8 shadow-lg" data-reveal-up>
        <div class="relative z-10">
            <p class="text-xs font-bold text-brand-accent tracking-widest uppercase mb-2">🗺️ RENCANAKAN PERJALANAN</p>
            <h3 class="text-3xl md:text-4xl font-serif font-bold mb-4" data-reveal-words>Lihat semua destinasi di peta interaktif</h3>
            <p class="text-gray-300 text-sm max-w-2xl">Jelajahi destinasi berdasarkan kategori dan kabupaten atau kota, lalu pilih penanda untuk membuka detail destinasi.</p>
        </div>
        <div class="flex flex-col sm:flex-row gap-3 relative z-10 w-full md:w-auto">
            <a href="{{ route('map') }}" class="bg-brand-accent hover:bg-orange-800 text-white px-6 py-3 rounded-xl font-bold text-sm transition flex items-center justify-center gap-2">
                Buka Peta
            </a>
            <a href="{{ route('home') }}" class="bg-white/10 hover:bg-white/20 border border-white/20 text-white px-6 py-3 rounded-xl font-bold text-sm transition flex items-center justify-center gap-2">
                Kembali ke Beranda
            </a>
        </div>
    </div>

</div>
@endsection
