#include "asktreelib.h"
#include <cstdlib>
#include <iostream>

int ASK(std::vector<int> vertices) {
    std::cout << 'Q' << ' ' << vertices.size();
    for (int v : vertices) {
        std::cout << ' ' << v;
    }
    std::cout << std::endl;
    int result;
    if (!(std::cin >> result)) {
        std::exit(0);
    }
    return result;
}

void ANSWER(int u, int v) {
    std::cout << 'A' << ' ' << u << ' ' << v << std::endl;
}

int main() {
    int n;
    if (!(std::cin >> n)) {
        return 1;
    }
    SOLVE(n);
}
