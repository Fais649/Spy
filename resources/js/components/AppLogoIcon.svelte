<script lang="ts">
    let {
        class: className = '',
        ...rest
    }: {
        class?: string;
        [key: string]: unknown;
    } = $props();
</script>

<svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 400 200"
    width="100%"
    class="bg-black {className}"
    height="100%"
>
    <style>
        .base-text {
            font-family: 'Courier New', Courier, monospace;
            font-weight: 900;
            font-size: 140px;
            text-anchor: middle;
            dominant-baseline: middle;
            letter-spacing: -2px;
        }
        .chromatic-cyan {
            fill: rgba(0, 255, 255, 0.8);
        }
        .chromatic-red {
            fill: rgba(255, 0, 0, 0.8);
        }
        .text-white {
            fill: #ffffff;
        }
    </style>

    <text x="206" y="100" class="base-text chromatic-cyan">spy</text>
    <text x="194" y="100" class="base-text chromatic-red">spy</text>
    <text x="200" y="100" class="base-text text-white">spy</text>
</svg>
